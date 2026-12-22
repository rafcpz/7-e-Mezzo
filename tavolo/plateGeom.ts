// Where a point of the plate falls on screen. The coins live in plate units (centre 0,0, radius 1),
// seen from above; `tilt` squashes the depth to show the plate from a seat at the table (1 = from above).

export interface PlateGeom { cx: number; cy: number; R: number; tilt: number }

export const toScreen = (g: PlateGeom, x: number, y: number) => ({ x: g.cx + x * g.R, y: g.cy + y * g.R * g.tilt });

export const toPlate = (g: PlateGeom, sx: number, sy: number) => ({ x: (sx - g.cx) / g.R, y: (sy - g.cy) / (g.R * g.tilt) });
