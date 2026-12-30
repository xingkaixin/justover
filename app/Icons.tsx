import { Canvas, Path2D } from "nsh";

const trophyHandles = new Path2D(
  "M9 6H2Q2 17 12 17M23 6H30Q30 17 20 17M14 18L13 24L9 26V28H23V26L19 24L18 18",
);
const trophyCup = new Path2D("M7 3H25Q25 20 16 20T7 3Z");
const trophyStar = new Path2D(
  "m16 6 1.6 3 3.4.6-2.5 2.4.6 3.4-3.1-1.6-3.1 1.6.6-3.4L11 9.6l3.4-.6Z",
);

const carIconPath = new Path2D(
  "M3 10l2.6-5h12.8l2.6 5M3 10h18l1 3v5H2v-5ZM5 14h2m10 0h2M4 18v2m16-2v2",
);
const speakerBody = new Path2D("M3 9H7L12 5V19L7 15H3Z");
const speakerOn = new Path2D("M16 8Q20 12 16 16M19 5Q26 12 19 19");
const speakerOff = new Path2D("M16 10L21 15M21 10L16 15");
const helpPath = new Path2D("M7.7 8A4.35 4.25 0 1 1 14 12Q12 13 12 15M12 19V19.2");
const lockShackle = new Path2D("M7 10V7a5 5 0 0 1 10 0v3M12 15v2");
const closePath = new Path2D("M6 6L18 18M6 18L18 6");
const hintArrowPath = new Path2D("M15 3V7M15 16V22M15 31V48L4 37M15 48L26 37");
const memoSquigglePath = new Path2D("M3 10Q46 1 116 5Q44 7 30 13");
const checkMarkPath = new Path2D("M4 10.5L8.2 14.5L16 6");

export function TrophyIcon(props: { size?: number }) {
  const s = () => props.size ?? 26;
  return (
    <Canvas
      style={{ width: s(), height: s(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = s() / 32;
        cx.scale(scale, scale);
        cx.fillStyle = "#ffc634";
        cx.strokeStyle = "#67411b";
        cx.lineWidth = 1.8;
        cx.lineJoin = "round";
        cx.lineCap = "round";
        cx.fill(trophyHandles);
        cx.stroke(trophyHandles);
        cx.fill(trophyCup);
        cx.stroke(trophyCup);
        cx.fillStyle = "#fff7cc";
        cx.fill(trophyStar);
      }}
    />
  );
}

export function CarIcon(props: { size?: number; color?: string }) {
  const s = () => props.size ?? 22;
  return (
    <Canvas
      style={{ width: s(), height: s(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = s() / 24;
        cx.scale(scale, scale);
        cx.strokeStyle = props.color ?? "#202d41";
        cx.lineWidth = 2;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.stroke(carIconPath);
      }}
    />
  );
}

export function SoundIcon(props: { enabled: boolean; size?: number; color?: string }) {
  const s = () => props.size ?? 23;
  return (
    <Canvas
      style={{ width: s(), height: s(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = s() / 24;
        const c = props.color ?? "#202d41";
        cx.scale(scale, scale);
        cx.fillStyle = c;
        cx.strokeStyle = c;
        cx.lineWidth = 2.4;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.fill(speakerBody);
        cx.stroke(speakerBody);
        cx.stroke(props.enabled ? speakerOn : speakerOff);
      }}
    />
  );
}

export function HelpIcon(props: { size?: number; color?: string }) {
  const s = () => props.size ?? 23;
  return (
    <Canvas
      style={{ width: s(), height: s(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = s() / 24;
        cx.scale(scale, scale);
        cx.strokeStyle = props.color ?? "#202d41";
        cx.lineWidth = 2.4;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.stroke(helpPath);
      }}
    />
  );
}

export function LockIcon(props: { size?: number; color: string }) {
  const s = () => props.size ?? 18;
  return (
    <Canvas
      style={{ width: s(), height: s(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = s() / 24;
        cx.scale(scale, scale);
        cx.strokeStyle = props.color;
        cx.lineWidth = 2.5;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.beginPath();
        cx.roundRect(4, 10, 16, 12, 3);
        cx.stroke();
        cx.stroke(lockShackle);
      }}
    />
  );
}

export function CloseIcon(props: { size?: number; color?: string }) {
  const s = () => props.size ?? 22;
  return (
    <Canvas
      style={{ width: s(), height: s(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = s() / 24;
        cx.scale(scale, scale);
        cx.strokeStyle = props.color ?? "#202d41";
        cx.lineWidth = 2.5;
        cx.lineCap = "round";
        cx.stroke(closePath);
      }}
    />
  );
}

export function HintArrowIcon(props: { height: number; color: string }) {
  const w = () => (props.height * 30) / 52;
  return (
    <Canvas
      style={{ width: w(), height: props.height, pointerEvents: "none" }}
      draw={(cx) => {
        const scale = props.height / 52;
        cx.scale(scale, scale);
        cx.strokeStyle = props.color;
        cx.lineWidth = 3.6;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.stroke(hintArrowPath);
      }}
    />
  );
}

export function MemoSquiggle(props: { width: number }) {
  const h = () => (props.width * 15) / 120;
  return (
    <Canvas
      style={{ width: props.width, height: h(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = props.width / 120;
        cx.scale(scale, scale);
        cx.strokeStyle = "#f15b34";
        cx.lineWidth = 3;
        cx.lineCap = "round";
        cx.stroke(memoSquigglePath);
      }}
    />
  );
}

export function CheckMarkIcon(props: { size?: number; color?: string }) {
  const s = () => props.size ?? 14;
  return (
    <Canvas
      style={{ width: s(), height: s(), pointerEvents: "none" }}
      draw={(cx) => {
        const scale = s() / 20;
        cx.scale(scale, scale);
        cx.strokeStyle = props.color ?? "#ffffff";
        cx.lineWidth = 2.8;
        cx.lineCap = "round";
        cx.lineJoin = "round";
        cx.stroke(checkMarkPath);
      }}
    />
  );
}
