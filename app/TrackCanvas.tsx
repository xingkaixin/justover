import { Canvas, Image, View, type CanvasRenderingContext2D, type GestureResponderEvent } from "nsh";
import {
  carLength,
  distancePastLine,
  edgeDistance,
  type Failure,
  type Pose,
  type Start,
} from "../src/game";
import type { Surface } from "../src/tuning";
import type { CameraFrame, TrackLayout } from "./layout";

function drawFinishLine(cx: CanvasRenderingContext2D, lane: number, surface: Surface) {
  const length = lane * 0.57;
  cx.save();
  cx.fillStyle = surface === "felt" ? "#ff705b" : "#d62d1f";
  cx.fillRect(-length, -1, 2 * length, 2);
  for (const side of [-1, 1]) {
    cx.beginPath();
    cx.arc(side * length, 0, 3.5, 0, Math.PI * 2);
    cx.fill();
  }
  cx.restore();
}

function drawTableEdge(cx: CanvasRenderingContext2D, y: number, width: number, lane: number) {
  if (y <= 0) return;
  cx.save();
  const floor = cx.createLinearGradient(0, y - 160, 0, y);
  floor.addColorStop(0, "#384759");
  floor.addColorStop(1, "#172134");
  cx.fillStyle = floor;
  cx.fillRect(0, 0, width, y);

  cx.fillStyle = "#9b5a2f";
  cx.fillRect(0, y, width, 3);
  cx.fillStyle = "#ffe4af";
  cx.fillRect(0, y + 3, width, 2);

  const stripe = Math.max(6, lane * 0.025);
  cx.translate((width - lane) / 2, y);
  cx.beginPath();
  cx.rect(0, 0, lane, stripe);
  cx.clip();
  cx.fillStyle = "#ffbe34";
  cx.fillRect(0, 0, lane, stripe);
  cx.fillStyle = "#263246";
  cx.transform(1, 0, -0.7, 1, 0, 0);
  for (let x = -stripe * 2; x < lane + stripe * 2; x += stripe * 2) {
    cx.fillRect(x, 0, stripe, stripe);
  }
  cx.restore();
}

export interface TrackCanvasProps {
  layout: TrackLayout;
  camera: CameraFrame;
  surface: Surface;
  spriteUrl: string | null;
  pose: Pose;
  origin: Start;
  aiming: boolean;
  launched: boolean;
  failure: Failure;
  fall: number;
  lift: number;
  cursor: "default" | "grab" | "grabbing";
  onStartDrag: (e: GestureResponderEvent) => boolean;
  onGrantDrag: (e: GestureResponderEvent) => boolean;
  onMoveDrag: (e: GestureResponderEvent) => void;
  onReleaseDrag: (e: GestureResponderEvent) => void;
  onCancelDrag: () => void;
}

export function TrackCanvas(props: TrackCanvasProps) {
  const carGeometry = () => {
    const { width, scale } = props.layout;
    const { factor, ground } = props.camera;
    const pose = props.pose;
    const origin = props.origin;
    const lift = props.lift;
    const fall = props.fall;

    const h = carLength * scale * factor;
    const w = (h * 18) / 31;
    const tailX = width / 2 + pose.x * scale * factor;
    const tailY = ground + (origin.y - pose.y) * scale * factor;

    const liftScale = 1 + lift * 0.09;
    let transform = `scale(${liftScale}) rotate(${pose.angle}rad)`;
    if (fall > 0) {
      const dropY = -h * (0.95 * fall + 0.35 * fall * fall);
      const sx = 1 - 0.4 * fall;
      const sy = Math.max(0.01, Math.cos((fall * Math.PI) / 2));
      transform += ` translateY(${dropY}px) scaleX(${sx}) scaleY(${sy})`;
    }

    const shadowX = h * 0.016;
    const shadowY = h * (0.045 + lift * 0.1);
    const shadowBlur = h * 0.055;

    return {
      left: tailX - w / 2,
      top: tailY - h,
      width: w,
      height: h,
      transform,
      opacity: fall > 0 ? Math.max(0, 1 - fall * fall * fall) : 1,
      filter: `drop-shadow(${shadowX}px ${shadowY}px ${shadowBlur}px #48210ac4)`,
    };
  };

  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
      }}
    >
      <Canvas
        testID="track-canvas"
        accessibilityLabel="回力车赛道，下拉蓄力，上推锁轮，松手发车"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          cursor: props.cursor,
        }}
        activeStyle={{ cursor: "grabbing" }}
        onStartShouldSetResponder={(e) => props.onStartDrag(e)}
        onResponderGrant={(e) => props.onGrantDrag(e)}
        onResponderMove={(e) => props.onMoveDrag(e)}
        onResponderRelease={(e) => props.onReleaseDrag(e)}
        onResponderTerminate={() => props.onCancelDrag()}
        onResponderTerminationRequest={() => false}
        draw={(cx) => {
          const { width, height, scale, lane } = props.layout;
          const { factor, ground, goal } = props.camera;
          const surface = props.surface;
          const pose = props.pose;
          const origin = props.origin;
          const aiming = props.aiming;
          const launched = props.launched;
          const failure = props.failure;
          const lift = props.lift;

          // Track lane wash, sidelines, start line, and finish line
          cx.save();
          cx.translate(width / 2, ground);
          cx.scale(factor, factor);

          const wash = cx.createLinearGradient(0, -ground / factor, 0, (height - ground) / factor);
          wash.addColorStop(0.08, "#fffefa00");
          wash.addColorStop(0.35, "#fffefa25");
          wash.addColorStop(1, "#fffefa00");
          cx.fillStyle = wash;
          cx.fillRect(-lane / 2, -ground / factor, lane, height / factor);

          const dash = Math.min(23, height * 0.023);
          const step = 1.85 * dash;
          const marking = surface === "ice" ? "#4a80a3" : "#fffbed";
          for (const side of [-1, 1]) {
            const x = (lane / 2) * side;
            cx.fillStyle = failure === "side" && side === Math.sign(pose.x) ? "#d62d1f" : marking;
            for (
              let y = -Math.ceil(ground / (factor * step)) * step;
              y < (height - ground) / factor;
              y += step
            ) {
              const v = (ground + y * factor) / height;
              cx.globalAlpha = 0.85 * Math.max(0, Math.min(1, (v - 0.12) * 5, (1 - v) * 5));
              cx.fillRect(x - 1.6, y, 3.2, dash);
            }
          }

          const opacity = launched ? 0 : 1;
          const startLineY = goal - distancePastLine(origin, origin.target) * scale;
          cx.globalAlpha = 0.85 * opacity;
          cx.fillStyle = marking;
          cx.fillRect(-lane / 2, startLineY - 1, lane, 2);
          if (width > 600 && opacity > 0) {
            cx.font = `700 ${Math.max(12, Math.min(17, height * 0.018))}px system-ui`;
            cx.fillStyle =
              surface === "felt" ? "#fffbe9" : surface === "ice" ? "#2d5176" : "#865325";
            cx.textAlign = "right";
            cx.fillText("起点", -lane / 2 - 11, startLineY + 5);
          }

          cx.globalAlpha = launched
            ? Math.min(1, Math.max(0, ((ground + goal * factor) / height) * 10 - 1.5))
            : 0;
          cx.translate(0, goal);
          drawFinishLine(cx, lane, surface);
          cx.restore();

          // Table cliff edge & caution stripe
          const edgeY = ground + (goal - edgeDistance * scale) * factor;
          drawTableEdge(cx, edgeY, width, lane * factor);

          // Target distance banner before launch
          if (opacity > 0) {
            cx.save();
            cx.globalAlpha = opacity;
            const font = Math.max(16, Math.min(24, height * 0.026));
            cx.font = `800 ${font}px system-ui`;
            cx.fillStyle =
              surface === "felt" ? "#ffeb94" : surface === "ice" ? "#123e69" : "#a1281b";
            cx.textAlign = "center";
            cx.fillText(
              `↑  目标线  ${(-distancePastLine(origin, origin.target) / 1000).toFixed(2)} m`,
              width / 2,
              height * 0.265,
            );
            cx.restore();
          }

          // Aiming direction arrow ahead of the car
          if (aiming) {
            cx.save();
            cx.translate(width / 2, ground);
            cx.scale(factor, factor);
            const carHeight = carLength * scale;
            cx.translate(pose.x * scale, (origin.y - pose.y) * scale);
            cx.scale(1 + lift * 0.09, 1 + lift * 0.09);
            cx.rotate(pose.angle);
            cx.strokeStyle = surface === "felt" ? "#fffbe9" : "#22334cbc";
            cx.lineWidth = 3;
            cx.lineCap = "round";
            cx.lineJoin = "round";
            const tip = -carHeight * 1.38;
            cx.beginPath();
            cx.moveTo(0, -carHeight * 1.07);
            cx.lineTo(0, tip);
            cx.moveTo(-7, tip + 8);
            cx.lineTo(0, tip);
            cx.lineTo(7, tip + 8);
            cx.stroke();
            cx.restore();
          }
        }}
      />

      {/* Native SVG car sprite composited above track markings (supports dynamic blob: liveries) */}
      <If when={Boolean(props.spriteUrl)}>
        <View
          testID="car-sprite"
          style={{
            position: "absolute",
            left: carGeometry().left,
            top: carGeometry().top,
            width: carGeometry().width,
            height: carGeometry().height,
            transformOrigin: "50% 100%",
            transform: carGeometry().transform,
            opacity: carGeometry().opacity,
            pointerEvents: "none",
          }}
        >
          <Image
            src={props.spriteUrl ?? ""}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              filter: carGeometry().filter,
            }}
          />
        </View>
      </If>
    </View>
  );
}
