import { Canvas, Image, Text, View } from "nsh";
import type { Surface } from "../src/tuning";
import type { CameraFrame, TrackLayout } from "./layout";
import { MemoSquiggle } from "./Icons";
import mapleTex from "../public/maple.webp";
import iceTex from "../public/ice.webp";
import feltTex from "../public/felt.webp";
import notebookSvg from "../public/notebook.svg";
import pencilSvg from "../public/pencil.svg";
import stickSvg from "../public/stick.svg";
import NoteFont from "../public/note.woff";

const surfaceBackdrop: Record<Surface, { base: string; vignette: string }> = {
  wood: {
    base: "#ecba81",
    vignette: "radial-gradient(ellipse at 42% 54%, #fff2d960, #ffdfa82b 50%, #79370621 110%)",
  },
  ice: {
    base: "#a9d6ec",
    vignette: "radial-gradient(ellipse at 47% 76%, #effeff4d, #3477a526 62%, #246ba052)",
  },
  felt: {
    base: "#0e5e48",
    vignette: "radial-gradient(ellipse at 48% 78%, #57e5b224, transparent 45%, #00281a66)",
  },
};

function PaperClip(props: {
  color: string;
  unit: number;
  left?: number;
  right?: number;
  top: number;
  rotate: number;
}) {
  const w = () => props.unit * 2.6;
  const h = () => props.unit * 6.8;
  return (
    <Canvas
      style={{
        position: "absolute",
        left: props.left,
        right: props.right,
        top: props.top,
        width: w(),
        height: h(),
        rotate: `${props.rotate}deg`,
        pointerEvents: "none",
      }}
      draw={(cx, { width, height }) => {
        const u = width / 2.6;
        cx.save();
        cx.shadowColor = "#53290788";
        cx.shadowOffsetX = u * 0.08;
        cx.shadowOffsetY = u * 0.16;
        cx.shadowBlur = u * 0.12;
        cx.strokeStyle = props.color;
        cx.lineWidth = u * 0.26;
        cx.lineCap = "round";
        cx.beginPath();
        const cxMid = width / 2;
        // Classic nested wire paperclip loop.
        cx.moveTo(cxMid - u * 0.72, height - u * 1.1);
        cx.lineTo(cxMid - u * 0.72, u * 1.25);
        cx.arc(cxMid, u * 1.25, u * 0.72, Math.PI, 0, false);
        cx.lineTo(cxMid + u * 0.72, height - u * 1.15);
        cx.arc(cxMid + u * 0.16, height - u * 1.15, u * 0.56, 0, Math.PI, false);
        cx.lineTo(cxMid - u * 0.4, u * 1.65);
        cx.arc(cxMid - u * 0.03, u * 1.65, u * 0.37, Math.PI, 0, false);
        cx.lineTo(cxMid + u * 0.34, height - u * 1.85);
        cx.stroke();
        cx.restore();
      }}
    />
  );
}

function CoffeeCup(props: { unit: number; top: number; right: number }) {
  const size = () => props.unit * 17;
  const pad = () => props.unit * 0.85;
  return (
    <View
      style={{
        position: "absolute",
        top: props.top,
        right: props.right,
        width: size(),
        height: size(),
        pointerEvents: "none",
      }}
    >
      {/* Mug handle behind the rim */}
      <View
        style={{
          position: "absolute",
          width: props.unit * 6,
          height: props.unit * 2.65,
          left: -props.unit * 3.1,
          bottom: props.unit * 0.02,
          rotate: "-42deg",
          borderRadius: props.unit * 2,
          backgroundImage: "linear-gradient(165deg, #c1ac90, #fffef5 35%, #fff9e9 62%, #bfb09b)",
          boxShadow: `0 ${props.unit * 0.5}px ${props.unit * 0.6}px #4a230958`,
        }}
      />
      {/* Ceramic cup body */}
      <View
        style={{
          width: size(),
          height: size(),
          borderRadius: 9999,
          padding: pad(),
          backgroundImage: "linear-gradient(125deg, #fffef5 15%, #f4eadd 61%, #c7b4a0 84%)",
          boxShadow: `inset ${-props.unit * 0.15}px ${-props.unit * 0.2}px ${props.unit * 0.34}px #ae9c8b, inset ${props.unit * 0.16}px ${props.unit * 0.22}px ${props.unit * 0.2}px #ffffff, ${props.unit * 0.4}px ${props.unit * 0.7}px ${props.unit * 0.4}px #5023064a, ${props.unit * 0.8}px ${props.unit * 1.4}px ${props.unit * 1.6}px #73360340`,
        }}
      >
        {/* Espresso & crema */}
        <View
          style={{
            flex: 1,
            borderRadius: 9999,
            overflow: "hidden",
            backgroundImage:
              "radial-gradient(circle at 27% 14%, #c98947 0.7%, transparent 1.2%), radial-gradient(circle at 30% 12%, #c98947 0.4%, transparent 0.9%), radial-gradient(circle at 91% 62%, #e8bf8f 0.8%, transparent 1.2%), radial-gradient(circle at 92% 58%, #e8bf8f 0.5%, transparent 1.1%), radial-gradient(circle, #321509 40%, #51220a 60%, #a96428 64%, #4e230c 66%, #e5d8c1 67%)",
            boxShadow: `inset ${props.unit * 0.2}px ${props.unit * 0.52}px ${props.unit * 0.6}px #38201185`,
          }}
        >
          {/* Specular coffee highlight */}
          <View
            style={{
              position: "absolute",
              top: "14%",
              left: "15%",
              width: "46%",
              height: "36%",
              borderRadius: 9999,
              rotate: "-28deg",
              backgroundImage: "linear-gradient(125deg, #ffffff55, transparent 58%)",
            }}
          />
        </View>
      </View>
    </View>
  );
}

function StickyNote(props: {
  fontSize: number;
  top: number;
  right: number;
  hidden: boolean;
  compact?: boolean;
}) {
  const fontSize = () => props.fontSize;
  const w = () => fontSize() * (props.compact ? 6.0 : 6.5);
  const h = () => fontSize() * (props.compact ? 5.45 : 6.2);
  return (
    <View
      style={{
        position: "absolute",
        right: props.right,
        top: props.top,
        width: w(),
        height: h(),
        paddingTop: fontSize() * (props.compact ? 1.1 : 1.25),
        paddingLeft: fontSize() * (props.compact ? 0.62 : 0.95),
        rotate: "9deg",
        opacity: props.hidden ? 0 : 1,
        backgroundImage: "linear-gradient(163deg, #ffe771, #fff294 80%, #ffe265)",
        borderBottomRightRadius: fontSize() * 0.6,
        boxShadow: `${fontSize() * 0.09}px ${fontSize() * 0.22}px ${fontSize() * 0.28}px #723a1550`,
        pointerEvents: "none",
      }}
    >
      {/* Translucent masking tape */}
      <View
        style={{
          position: "absolute",
          left: w() * 0.22,
          top: -h() * 0.07,
          width: w() * 0.55,
          height: h() * 0.17,
          rotate: "-13deg",
          backgroundColor: "#fffae594",
          borderRadius: 2,
        }}
      />
      <Text
        style={{
          fontFamily: NoteFont,
          fontSize: fontSize(),
          lineHeight: fontSize() * 1.38,
          color: "#202d41",
        }}
      >
        {"车尾过线\n越近越好！"}
      </Text>
      <View style={{ marginTop: fontSize() * 0.06 }}>
        <MemoSquiggle width={fontSize() * 4} />
      </View>
    </View>
  );
}

function HockeyPuck(props: {
  unit: number;
  diameterFactor?: number;
  left?: number;
  right?: number;
  top: number;
  rotate?: number;
}) {
  const size = () => props.unit * (props.diameterFactor ?? 8);
  return (
    <View
      style={{
        position: "absolute",
        left: props.left,
        right: props.right,
        top: props.top,
        width: size(),
        height: size(),
        borderRadius: 9999,
        rotate: `${props.rotate ?? 0}deg`,
        backgroundImage: "radial-gradient(circle at 25% 20%, #49525d, #19222d 78%)",
        boxShadow: `inset ${props.unit * 0.12}px ${props.unit * 0.16}px ${props.unit * 0.2}px #ffffff54, 0 ${props.unit * 0.45}px 0 #0c1820, ${props.unit * 0.25}px ${props.unit * 0.84}px ${props.unit * 0.63}px #193a5980`,
        pointerEvents: "none",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: "8%",
          left: "8%",
          right: "8%",
          bottom: "8%",
          borderRadius: 9999,
          borderWidth: Math.max(1, props.unit * 0.16),
          borderColor: "#111f2c",
          boxShadow: `0 ${props.unit * 0.09}px 0 #ffffff35`,
        }}
      />
      <View
        style={{
          position: "absolute",
          top: "17%",
          left: "17%",
          right: "17%",
          bottom: "17%",
          borderRadius: 9999,
          borderWidth: Math.max(0.75, props.unit * 0.07),
          borderColor: "#111f2c",
        }}
      />
    </View>
  );
}

function PoolBall(props: {
  unit: number;
  diameterFactor?: number;
  color: string;
  num?: string;
  left?: number;
  right?: number;
  top: number;
  rotate?: number;
}) {
  const size = () => props.unit * (props.diameterFactor ?? 9);
  const badgeSize = () => size() * 0.48;
  return (
    <View
      style={{
        position: "absolute",
        left: props.left,
        right: props.right,
        top: props.top,
        width: size(),
        height: size(),
        borderRadius: 9999,
        rotate: `${props.rotate ?? 0}deg`,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: props.color,
        backgroundImage:
          "radial-gradient(ellipse at 32% 19%, #ffffffc2, transparent 15%), radial-gradient(circle at 36% 28%, #ffffff55, transparent 38%, #00000018 54%, #00000066 76%, #ffffff44 95%)",
        boxShadow: `inset 0 ${-props.unit * 0.2}px ${props.unit * 0.3}px #ffffff33, ${props.unit * 0.25}px ${props.unit * 0.48}px ${props.unit * 0.3}px #00281678, ${props.unit * 0.5}px ${props.unit * 0.9}px ${props.unit * 0.74}px #062d2470`,
        pointerEvents: "none",
      }}
    >
      <If when={Boolean(props.num)}>
        <View
          style={{
            width: badgeSize(),
            height: badgeSize(),
            borderRadius: 9999,
            alignItems: "center",
            justifyContent: "center",
            backgroundImage: "linear-gradient(145deg, #fffef4, #e6e2d9)",
          }}
        >
          <Text
            style={{
              fontSize: props.unit * 2.9,
              fontWeight: "900",
              color: "#212b32",
              lineHeight: props.unit * 3.1,
            }}
          >
            {props.num ?? ""}
          </Text>
        </View>
      </If>
    </View>
  );
}

export function DeskScene(props: {
  surface: Surface;
  layout: TrackLayout;
  camera: CameraFrame;
  hideMemo?: boolean;
}) {
  const unit = () => Math.min(props.layout.width * 0.01, props.layout.height * 0.0155);
  const wide = () => props.layout.width > props.layout.height;
  const compactAspect = () => props.layout.width / props.layout.height <= 11 / 10;
  const portraitPhone = () => props.layout.width <= 600 && props.layout.height > props.layout.width;
  const texture = () =>
    props.surface === "ice" ? iceTex : props.surface === "felt" ? feltTex : mapleTex;

  const backdropTiles = () => {
    const w = props.layout.width;
    const h = props.layout.height;
    const areaW = w * 1.4;
    const areaH = h * 3.0;
    const surf = props.surface;

    // Match each texture's natural aspect ratio so seamless edges align without cropping.
    const tileW =
      surf === "wood"
        ? Math.max(w, h * 1.34)
        : surf === "ice"
          ? 880
          : 720;
    const tileH = surf === "wood" ? tileW * (1800 / 2400) : tileW;

    const cols = Math.ceil(areaW / tileW) + 1;
    const rows = Math.ceil(areaH / tileH) + 1;
    const startX = (areaW - cols * tileW) / 2;
    const startY = areaH - rows * tileH;

    const tiles: Array<{ key: string; left: number; top: number; width: number; height: number }> =
      [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        tiles.push({
          key: `${surf}-${r}-${c}`,
          left: startX + c * tileW,
          top: startY + r * tileH,
          width: tileW + 1,
          height: tileH + 1,
        });
      }
    }
    return tiles;
  };

  const woodProps = () => {
    const u = unit();
    const w = props.layout.width;
    const h = props.layout.height;
    if (portraitPhone()) {
      const padW = Math.min(u * 42, h * 0.22);
      const pencilW = Math.min(u * 4, h * 0.02);
      const cupUnit = Math.min(u * 1.68, h * 0.01);
      const memoFont = Math.min(u * 4.3, h * 0.022);
      return {
        padW,
        padLeft: w * 0.12 - padW,
        padTop: h * 0.32,
        pencilW,
        pencilLeft: u * 6,
        pencilTop: h * 0.55,
        pencilRotate: "14deg",
        cupUnit,
        cupTop: h * 0.33,
        cupRight: -cupUnit * 10,
        memoFont,
        memoTop: h * 0.76,
        memoRight: -memoFont * 0.4,
        blueUnit: u * 1.45,
        blueLeft: w * 0.08,
        blueTop: h * 0.82,
        coralUnit: u * 1.5,
        coralLeft: w * 0.12,
        coralTop: h * 0.88,
        greenUnit: u * 1.5,
        greenRight: w * 0.07,
        greenTop: h * 0.6,
      };
    }
    const ca = compactAspect();
    return {
      padW: u * 26,
      padLeft: ca ? -u * 13 : -u * 8,
      padTop: h * 0.19,
      pencilW: u * 2.15,
      pencilLeft: ca ? u * 12 : u * 21.5,
      pencilTop: h * 0.37,
      pencilRotate: "24deg",
      cupUnit: u,
      cupTop: h * (ca ? 0.17 : 0.13),
      cupRight: ca ? -u * 5 : -u * 3.4,
      memoFont: u * 2.13,
      memoTop: h * (ca ? 0.51 : 0.54),
      memoRight: ca ? u * 3.2 : u * 9.6,
      blueUnit: u,
      blueLeft: w * 0.11,
      blueTop: h * 0.77,
      coralUnit: u,
      coralLeft: w * 0.16,
      coralTop: h * 0.83,
      greenUnit: u,
      greenRight: w * (ca ? 0.12 : 0.25),
      greenTop: h * 0.4,
    };
  };

  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: props.layout.width,
        height: props.layout.height,
        transformOrigin: [props.layout.width / 2, props.camera.startY],
        translate: [0, props.camera.scroll],
        scale: props.camera.factor,
        pointerEvents: "none",
      }}
    >
      {/* Extended tabletop surface (reaches far above y=0 for camera scroll) */}
      <View
        style={{
          position: "absolute",
          left: -props.layout.width * 0.2,
          width: props.layout.width * 1.4,
          top: -props.layout.height * 1.8,
          height: props.layout.height * 3.0,
          backgroundColor: surfaceBackdrop[props.surface].base,
          overflow: "hidden",
        }}
      >
        <Each of={backdropTiles()} key={(t) => t.key}>
          {(tile) => (
            <Image
              src={texture()}
              style={{
                position: "absolute",
                left: tile().left,
                top: tile().top,
                width: tile().width,
                height: tile().height,
                objectFit: "fill",
              }}
            />
          )}
        </Each>
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundImage: surfaceBackdrop[props.surface].vignette,
          }}
        />
      </View>

      {/* WOOD DESK PROPS */}
      <If when={props.surface === "wood"}>
        <>
          <Image
            src={notebookSvg}
            style={{
              position: "absolute",
              width: woodProps().padW,
              height: woodProps().padW * (374 / 340),
              left: woodProps().padLeft,
              top: woodProps().padTop,
              rotate: "-16deg",
              filter: `drop-shadow(${unit() * 0.15}px ${unit() * 0.4}px ${unit() * 0.32}px #70300450)`,
            }}
          />
          <Image
            src={pencilSvg}
            style={{
              position: "absolute",
              width: woodProps().pencilW,
              height: woodProps().pencilW * (407 / 34),
              left: woodProps().pencilLeft,
              top: woodProps().pencilTop,
              rotate: woodProps().pencilRotate,
              filter: `drop-shadow(${unit() * 0.22}px ${unit() * 0.32}px ${unit() * 0.17}px #70300475)`,
            }}
          />
          <CoffeeCup
            unit={woodProps().cupUnit}
            top={woodProps().cupTop}
            right={woodProps().cupRight}
          />
          <StickyNote
            fontSize={woodProps().memoFont}
            top={woodProps().memoTop}
            right={woodProps().memoRight}
            hidden={Boolean(props.hideMemo)}
            compact={portraitPhone()}
          />
          <PaperClip
            color="#297bb5"
            unit={woodProps().blueUnit}
            left={woodProps().blueLeft}
            top={woodProps().blueTop}
            rotate={57}
          />
          <PaperClip
            color="#ed4d35"
            unit={woodProps().coralUnit}
            left={woodProps().coralLeft}
            top={woodProps().coralTop}
            rotate={-21}
          />
          <PaperClip
            color="#329c89"
            unit={woodProps().greenUnit}
            right={woodProps().greenRight}
            top={woodProps().greenTop}
            rotate={38}
          />
          <If when={wide()}>
            <>
              <Image
                src={pencilSvg}
                style={{
                  position: "absolute",
                  right: props.layout.width * 0.19,
                  top: props.camera.finishEdgeY + props.layout.height * 0.05,
                  width: Math.min(unit() * 2.15, props.layout.height * 0.025),
                  height: Math.min(unit() * 2.15, props.layout.height * 0.025) * (407 / 34),
                  rotate: "-24deg",
                  filter: `hue-rotate(175deg) drop-shadow(${unit() * 0.22}px ${unit() * 0.32}px ${unit() * 0.17}px #70300475)`,
                }}
              />
              <PaperClip
                color="#ec4331"
                unit={unit()}
                left={props.layout.width * 0.2}
                top={props.camera.finishEdgeY + props.layout.height * 0.13}
                rotate={35}
              />
              <PaperClip
                color="#ebac00"
                unit={unit()}
                left={props.layout.width * 0.16}
                top={props.camera.finishEdgeY + props.layout.height * 0.05}
                rotate={-57}
              />
            </>
          </If>
        </>
      </If>

      {/* ICE RINK PROPS */}
      <If when={props.surface === "ice"}>
        <>
          {/* Faceoff circle on the right */}
          <View
            style={{
              position: "absolute",
              right: -unit() * (wide() ? 10 : 18),
              top: props.layout.height * (wide() ? 0.2 : 0.31),
              width: unit() * 32,
              height: unit() * 32,
              borderRadius: 9999,
              borderWidth: Math.max(2, unit() * 0.6),
              borderColor: "#dc4e4d8f",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                position: "absolute",
                width: unit() * 17,
                height: unit() * 8,
                borderLeftWidth: Math.max(2, unit() * 0.55),
                borderRightWidth: Math.max(2, unit() * 0.55),
                borderColor: "#dc4e4d8f",
              }}
            />
            <View
              style={{
                width: unit() * 4,
                height: unit() * 4,
                borderRadius: 9999,
                backgroundColor: "#dc4e4d8f",
              }}
            />
          </View>
          <Image
            src={stickSvg}
            style={{
              position: "absolute",
              width: wide() ? Math.min(unit() * 19, props.layout.height * 0.28) : unit() * 20,
              height:
                (wide() ? Math.min(unit() * 19, props.layout.height * 0.28) : unit() * 20) *
                (524 / 210),
              left: props.layout.width * (wide() ? 0.04 : -0.03),
              top: props.layout.height * (wide() ? 0.16 : 0.32),
              rotate: "21deg",
              filter: `drop-shadow(${unit() * 0.3}px ${unit() * 0.6}px ${unit() * 0.34}px #193a5963)`,
            }}
          />
          <HockeyPuck
            unit={unit()}
            diameterFactor={wide() ? 8 : 10}
            left={props.layout.width * (wide() ? 0.17 : 0.06)}
            top={props.layout.height * (wide() ? 0.74 : 0.68)}
          />
          <HockeyPuck
            unit={unit()}
            diameterFactor={wide() ? 8 : 10}
            right={props.layout.width * (wide() ? 0.18 : 0.12)}
            top={props.camera.finishEdgeY + props.layout.height * 0.1}
            rotate={-14}
          />
        </>
      </If>

      {/* FELT POOL TABLE PROPS */}
      <If when={props.surface === "felt"}>
        <>
          {/* Pool cue */}
          <View
            style={{
              position: "absolute",
              left: props.layout.width * (wide() ? 0.09 : 0.02),
              top: props.layout.height * (wide() ? 0.09 : 0.2),
              width: unit() * 2,
              height: props.layout.height * (wide() ? 0.81 : 0.52),
              borderRadius: unit() * 0.4,
              rotate: "14deg",
              backgroundImage:
                "linear-gradient(90deg, #21140c45, #ffffff77 35%, transparent 64%, #240f0066), linear-gradient(180deg, #3f799b 1.8%, #fff9db 1.8%, #fff9db 6%, #e8bc77 6%, #e8bc77 62%, #202833 62%, #202833 64%, #e1bd81 64%, #e1bd81 67%, #392526 67%, #392526 94%, #ffd89a 94%, #ffd89a 96%, #192229 96%)",
              boxShadow: `${unit() * 0.22}px ${unit() * 0.26}px ${unit() * 0.28}px #001e1388`,
            }}
          />
          <PoolBall
            unit={unit()}
            diameterFactor={wide() ? 9 : 11}
            color="#0e151b"
            num="8"
            right={props.layout.width * (wide() ? 0.14 : 0.07)}
            top={props.layout.height * 0.32}
            rotate={22}
          />
          <PoolBall
            unit={unit()}
            diameterFactor={wide() ? 9 : 11}
            color="#ffb300"
            num="1"
            right={props.layout.width * (wide() ? 0.06 : 0.01)}
            top={props.layout.height * 0.32 + unit() * (wide() ? 6 : 11)}
            rotate={-29}
          />
          <PoolBall
            unit={unit()}
            diameterFactor={wide() ? 9 : 11}
            color="#e32727"
            num="3"
            left={props.layout.width * (wide() ? 0.17 : 0.03)}
            top={props.layout.height * (wide() ? 0.59 : 0.68)}
            rotate={-19}
          />
          <PoolBall
            unit={unit()}
            diameterFactor={wide() ? 9 : 11}
            color="#fffbea"
            right={props.layout.width * (wide() ? 0.22 : 0.04)}
            top={props.layout.height * (wide() ? 0.71 : 0.76)}
          />
          <PoolBall
            unit={unit()}
            diameterFactor={wide() ? 9 : 11}
            color="#7142bb"
            num="4"
            left={props.layout.width * (wide() ? 0.2 : 0.09)}
            top={props.camera.finishEdgeY + props.layout.height * 0.07}
            rotate={35}
          />
        </>
      </If>
    </View>
  );
}
