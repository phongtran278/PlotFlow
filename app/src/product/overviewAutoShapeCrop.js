import { detectLotShapeFromImageData } from "../floorplan/autoLotShape.js";

/**
 * Narrow colored lots (e.g. Vịnh Tiên townhouses) have dark code text spanning almost the full
 * lot width, which splits the interior into tiny fragments during barrier flood-fill.
 * Inpainting the core of the known text box (inset heavily on the narrow axis so lot borders stay
 * intact) and lifting pixels matching the lot's solid fill color to near-white lets autoLotShape
 * recover exact lot boundaries across both narrow townhouses and colored villas.
 */
function preprocessLotCrop(imageData, textBox) {
  const { data, width: w, height: h } = imageData;
  const out = new Uint8ClampedArray(data);
  if (!textBox) return { data: out, width: w, height: h };
  const [tx0, ty0, tx1, ty1] = textBox;
  const tw = tx1 - tx0;
  const th = ty1 - ty0;
  if (!(tw > 1 && th > 1)) return { data: out, width: w, height: h };

  const padX = tw <= th ? tw * 0.28 : tw * 0.04;
  const padY = th < tw ? th * 0.28 : th * 0.04;
  const ix0 = Math.max(1, Math.floor(tx0 + padX));
  const iy0 = Math.max(1, Math.floor(ty0 + padY));
  const ix1 = Math.min(w - 2, Math.ceil(tx1 - padX));
  const iy1 = Math.min(h - 2, Math.ceil(ty1 - padY));

  const rs = [];
  const gs = [];
  const bs = [];
  for (let py = iy0; py <= iy1; py += 1) {
    for (let px = ix0; px <= ix1; px += 1) {
      const i = (py * w + px) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (0.2126 * r + 0.7152 * g + 0.0722 * b > 105) {
        rs.push(r);
        gs.push(g);
        bs.push(b);
      }
    }
  }
  if (rs.length < 8) return { data: out, width: w, height: h };
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length * 0.65);
  const fr = rs[mid];
  const fg = gs[mid];
  const fb = bs[mid];

  for (let py = iy0; py <= iy1; py += 1) {
    for (let px = ix0; px <= ix1; px += 1) {
      const i = (py * w + px) * 4;
      out[i] = fr;
      out[i + 1] = fg;
      out[i + 2] = fb;
    }
  }
  if (0.2126 * fr + 0.7152 * fg + 0.0722 * fb < 225) {
    for (let i = 0; i < out.length; i += 4) {
      if (Math.hypot(out[i] - fr, out[i + 1] - fg, out[i + 2] - fb) < 42) {
        out[i] = 248;
        out[i + 1] = 248;
        out[i + 2] = 248;
      }
    }
  }
  return { data: out, width: w, height: h };
}


// Use exact normalized PDF page coordinates for seed and crop; the pixel detector
// uses sample centers indexed 0..N-1, while tile drawing uses pixel edges.
export function cropDetectionInputs(match, page, crop, width, height) {
  const box = match.bbox
    ? [Number(match.bbox.x0), Number(match.bbox.y0), Number(match.bbox.x1), Number(match.bbox.y1)]
    : [Number(match.x), Number(page.height) - Number(match.y) - Number(match.height),
       Number(match.x) + Number(match.width), Number(page.height) - Number(match.y)];
  if (!box.every(Number.isFinite) || box[2] <= box[0] || box[3] <= box[1]) throw Error("Invalid lot text coordinates");
  const x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2;
  const toX = v => (v - crop.x) / crop.w * width - 0.5;
  const toY = v => (v - crop.y) / crop.h * height - 0.5;
  return {
    anchor: {x: toX(x)/(width-1), y: toY(y)/(height-1)},
    textBox: [toX(box[0]), toY(box[1]), toX(box[2]), toY(box[3])],
  };
}

// Some Saigon Park perimeter lots have no black stroke along the road:
// the yellow fill itself ends at a low-luminance-contrast grey pavement.
// Make the chromatic edge visible to the same closed-boundary detector.
function yellowLotMask(imageData, anchor) {
  const {width:w,height:h,data}=imageData;
  const ax=Math.round(anchor.x*(w-1)), ay=Math.round(anchor.y*(h-1));
  let yellow=0,total=0;
  const isYellow=(r,g,b)=>r>150 && g>150 && Math.min(r,g)-b>24 && Math.abs(r-g)<55;
  for(let y=Math.max(0,ay-15);y<=Math.min(h-1,ay+15);y++)
    for(let x=Math.max(0,ax-15);x<=Math.min(w-1,ax+15);x++){
      const i=(y*w+x)*4;total++;if(isYellow(data[i],data[i+1],data[i+2]))yellow++;
    }
  if(yellow/Math.max(1,total)<0.22)return null;
  const out=new Uint8ClampedArray(data.length);
  for(let i=0;i<data.length;i+=4){
    const value=isYellow(data[i],data[i+1],data[i+2])?255:0;
    out[i]=out[i+1]=out[i+2]=value;out[i+3]=255;
  }
  return {width:w,height:h,data:out};
}

export async function detectOverviewCrop(imageData, match, page, crop, {custom = false, isCurrent = () => true} = {}) {
  const {width, height} = imageData;
  let {anchor, textBox} = cropDetectionInputs(match, page, crop, width, height);
  // The current change is a Saigon Park fix. Preserve the existing custom
  // project raster coordinate behavior and preprocessing order.
  if (custom) {
    anchor={x:(anchor.x*(width-1)+0.5)/width,y:(anchor.y*(height-1)+0.5)/height};
    textBox=textBox.map(v=>v+0.5);
  }
  if (!isCurrent()) return null;
  // Preserve native baseline and existing custom behavior. Only remove label
  // pixels as a fallback for a native lot whose border cannot be recovered.
  const preprocessed = () => preprocessLotCrop(imageData, textBox);
  let result = await detectLotShapeFromImageData(custom ? preprocessed() : imageData, anchor);
  if (!result?.accepted && isCurrent()) {
    result = await detectLotShapeFromImageData(custom ? imageData : preprocessed(), anchor);
  }
  if (!custom && !result?.accepted && isCurrent()) {
    const mask=yellowLotMask(imageData,anchor);
    if(mask) result=await detectLotShapeFromImageData(mask,anchor);
  }
  if (!isCurrent()) return null;
  if (!result?.accepted || custom) return result;
  // Convert normalized pixel-center indices back to the exact crop-edge frame.
  return {...result, shape: {...result.shape, points: result.shape.points.map(p => ({
    x: (p.x*(width-1)+0.5)/width, y: (p.y*(height-1)+0.5)/height,
  }))}};
}
