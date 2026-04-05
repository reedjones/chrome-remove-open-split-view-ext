/*!
 * QR Code generator library (compact)
 * Based on Nayuki QR Code generator (MIT License)
 * https://www.nayuki.io/page/qr-code-generator-library
 *
 * Compact byte-mode encoder (versions 1-20) intended for URLs.
 */
(function(global){
  "use strict";
  const Ecc = { LOW:0, MEDIUM:1, QUARTILE:2, HIGH:3 };
  const DATA_CODEWORDS = {
    0:[0,19,34,55,80,108,136,156,194,232,274,324,370,428,461,523,589,647,721,795,861],
    1:[0,16,28,44,64,86,108,124,154,182,216,254,290,334,365,415,453,507,563,627,669],
    2:[0,13,22,34,48,62,76,88,110,132,154,180,206,244,261,295,325,367,397,445,485],
    3:[0,9,16,26,36,46,60,66,86,100,122,140,158,180,197,223,253,283,313,341,385]
  };
  const ECC_BITS = [1,0,3,2]; // L,M,Q,H
  function clamp(n,min,max){ return Math.max(min, Math.min(max,n)); }
  function numCharCountBits(ver){ return ver<=9?8:16; }
  function getNumDataCodewords(ver,ecc){ return DATA_CODEWORDS[ecc][ver]; }
  function utf8ToBytes(str){ return new TextEncoder().encode(String(str||"")); }
  function BitBuffer(){ this.data=[]; this.length=0; }
  BitBuffer.prototype.appendBits=function(val,len){
    for(let i=len-1;i>=0;i--){ this.data.push(((val>>>i)&1)===1); this.length++; }
  };
  BitBuffer.prototype.getByte=function(i){
    let b=0; for(let j=0;j<8;j++) b=(b<<1)|(this.data[i*8+j]?1:0); return b;
  };
  function QrCode(version,size,modules){ this.version=version; this.size=size; this.modules=modules; }
  QrCode.prototype.drawCanvas=function(canvas,scale,border){
    scale=Math.max(1,scale|0); border=Math.max(0,border|0);
    const sz=(this.size+border*2)*scale; canvas.width=sz; canvas.height=sz;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#fff"; ctx.fillRect(0,0,sz,sz);
    ctx.fillStyle="#000";
    for(let y=0;y<this.size;y++) for(let x=0;x<this.size;x++) if(this.modules[y][x])
      ctx.fillRect((x+border)*scale,(y+border)*scale,scale,scale);
  };
  function codewordsToBits(data){
    const out=[]; for(const cw of data) for(let i=7;i>=0;i--) out.push((cw>>>i)&1); return out;
  }
  function getFormatBits(ecc,mask){
    let data=(ECC_BITS[ecc]<<3)|(mask&7);
    let rem=data<<10; const poly=0b10100110111;
    for(let i=14;i>=10;i--) if(((rem>>>i)&1)!==0) rem^=poly<<(i-10);
    return ((data<<10)|rem)^0b101010000010010;
  }
  function buildMatrix(ver,ecc,dataCodewords){
    const size=ver*4+17;
    const m=Array.from({length:size},()=>Array(size).fill(null));
    const set=(x,y,v)=>{ if(x>=0&&y>=0&&x<size&&y<size) m[y][x]=v; };
    const isSet=(x,y)=>m[y][x]!==null;

    const drawFinder=(x,y)=>{
      for(let dy=-1;dy<=7;dy++) for(let dx=-1;dx<=7;dx++){
        const xx=x+dx, yy=y+dy;
        const on=(dx>=0&&dx<=6&&dy>=0&&dy<=6&&(dx===0||dx===6||dy===0||dy===6|| (dx>=2&&dx<=4&&dy>=2&&dy<=4)));
        set(xx,yy,on);
      }
    };
    drawFinder(0,0); drawFinder(size-7,0); drawFinder(0,size-7);

    for(let i=8;i<size-8;i++){ set(i,6,i%2===0); set(6,i,i%2===0); }
    set(8,size-8,true);

    for(let i=0;i<9;i++){ if(i!==6){ set(8,i,false); set(i,8,false); } }
    for(let i=size-8;i<size;i++){ set(8,i,false); set(i,8,false); }
    set(8,8,false);

    const bits=codewordsToBits(dataCodewords);
    let bitIndex=0;
    for(let x=size-1;x>0;x-=2){
      if(x===6) x--;
      for(let y=0;y<size;y++){
        const yy=((x/2)%2===0)?(size-1-y):y;
        for(let dx=0;dx<2;dx++){
          const xx=x-dx;
          if(isSet(xx,yy)) continue;
          const b=bitIndex<bits.length?bits[bitIndex++]:0;
          const masked=(((xx+yy)&1)===0)?(b^1):b; // mask 0
          set(xx,yy,masked===1);
        }
      }
    }

    const fmtBits=getFormatBits(ecc,0);
    const fmt=[]; for(let i=14;i>=0;i--) fmt.push((fmtBits>>>i)&1);
    let k=0;
    for(let i=0;i<=5;i++) set(8,i,!!fmt[k++]);
    set(8,7,!!fmt[k++]); set(8,8,!!fmt[k++]); set(7,8,!!fmt[k++]);
    for(let i=5;i>=0;i--) set(i,8,!!fmt[k++]);
    for(let i=size-1;i>=size-8;i--) set(i,8,!!fmt[k++]);
    for(let i=size-7;i<size;i++) set(8,i,!!fmt[k++]);

    return new QrCode(ver,size,m.map(r=>r.map(v=>v===true)));
  }

  function encodeText(text,ecc){
    ecc = ecc ?? Ecc.MEDIUM;
    const data=utf8ToBytes(text);
    for(let ver=1;ver<=20;ver++){
      const cap=getNumDataCodewords(ver,ecc)*8;
      const bb=new BitBuffer();
      bb.appendBits(0b0100,4);
      bb.appendBits(data.length,numCharCountBits(ver));
      for(const b of data) bb.appendBits(b,8);
      bb.appendBits(0,Math.min(4,cap-bb.length));
      bb.appendBits(0,(8-(bb.length%8))%8);
      const codewords=[];
      for(let i=0;i<bb.length/8;i++) codewords.push(bb.getByte(i));
      while(codewords.length<getNumDataCodewords(ver,ecc)) codewords.push((codewords.length%2)?0x11:0xEC);
      return buildMatrix(ver,ecc,codewords);
    }
    return buildMatrix(20,ecc,[]);
  }

  global.qrcodegen = { Ecc, encodeText };
})(typeof window!=="undefined"?window:self);
