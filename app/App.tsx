import {
  batch,
  cleanup,
  createAnimatedValue,
  Easing,
  effect,
  Image,
  lifecycle,
  mount,
  platform,
  reduceMotion,
  safeArea,
  signal,
  Text,
  untracked,
  View,
  windowSize,
  type GestureResponderEvent,
  type KeyEvent,
  type ViewRef,
} from "nsh";
import { Button } from "nsh/base";
import { currentWindow, Menu, Window } from "nsh/desktop";
import { BackHandler, Haptics } from "nsh/mobile";
import {
  carLength,
  distancePastLine,
  launch,
  maxPull,
  millimeters,
  newStart,
  startWinding,
  windUp,
  type Failure,
  type Pose,
  type Start,
} from "../src/game";
import {
  disposeAudio,
  initAudio,
  playFinish,
  playLaunch,
  playLock,
  playMaxPull,
  playTick,
  soundEnabled,
  toggleSound,
  updateRoll,
} from "./audio";
import { DeskScene } from "./DeskScene";
import { GarageDialog } from "./GarageDialog";
import {
  activeTuning,
  defaultGarage,
  loadBestRecord,
  loadGarageSetup,
  pickNextSurface,
  recordKeyFor,
  saveBestRecord,
  saveGarageSetup,
  type GarageSetup,
} from "./garageStore";
import { HelpDialog } from "./HelpDialog";
import { CarIcon, HelpIcon, HintArrowIcon, LockIcon, SoundIcon, TrophyIcon } from "./Icons";
import { computeCamera, computeLayout } from "./layout";
import { liveryUrl, loadLiveryTemplates } from "./livery";
import { TrackCanvas } from "./TrackCanvas";
import logoSvg from "../public/logo.svg";

type GamePhase = "ready" | "charging" | "rolling" | "result";

function JustOverApp() {
  const isDesktop = platform.idiom === "desktop";
  const win = currentWindow();
  let stageRef: ViewRef | undefined;

  const size = signal({
    width: windowSize().width || (isDesktop ? 1080 : 393),
    height: windowSize().height || (isDesktop ? 780 : 852),
  });

  const setup = signal<GarageSetup>({ ...defaultGarage });
  const bestRecord = signal<number>(Infinity);
  const bestPulse = createAnimatedValue(1);

  const phase = signal<GamePhase>("ready");
  const startPose = signal<Start>(newStart());
  let wind = startWinding(startPose());
  let winding = wind(0);

  const originPose = signal<Start>(winding.origin);
  const carPose = signal<Pose>(startPose());
  const locks = signal(0);
  const returning = signal(false);
  const pullAmount = signal(0);
  const failure = signal<Failure>(null);
  const fallProgress = signal(0);
  const scoreDelta = signal(0);

  const garageOpen = signal(false);
  const helpOpen = signal(false);

  let pull = 0;
  let steer = 0;
  let pushing = false;
  let keyLastTime = 0;
  let drag: { x: number; y: number } | undefined;
  let rafId = 0;

  const layout = () => computeLayout(size().width, size().height);
  const camera = () => computeCamera(carPose(), originPose(), layout(), reduceMotion());
  const currentRecordKey = () => recordKeyFor(setup().surface, setup().model);

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function focusStage() {
    if (!isDesktop) return;
    setTimeout(() => stageRef?.focus(), 0);
  }

  async function refreshBest(s: GarageSetup) {
    const key = recordKeyFor(s.surface, s.model);
    const saved = await loadBestRecord(key);
    if (recordKeyFor(setup().surface, setup().model) === key) {
      bestRecord.set(saved);
    }
  }

  function reset(fromResult = false) {
    stopLoop();
    updateRoll(0);
    let currentSetup = setup();
    let nextStart = startPose();
    if (fromResult) {
      nextStart = newStart();
      if (currentSetup.shuffle) {
        currentSetup = { ...currentSetup, surface: pickNextSurface(currentSetup.surface) };
        setup.set(currentSetup);
        void saveGarageSetup(currentSetup);
        void refreshBest(currentSetup);
      }
    }

    wind = startWinding(nextStart);
    winding = wind(0);
    pull = 0;
    steer = 0;
    pushing = false;
    drag = undefined;

    batch(() => {
      startPose.set(nextStart);
      originPose.set(winding.origin);
      carPose.set(nextStart);
      locks.set(0);
      returning.set(false);
      pullAmount.set(0);
      failure.set(null);
      fallProgress.set(0);
      scoreDelta.set(0);
      phase.set("ready");
    });
    focusStage();
  }

  function cancel() {
    if (phase() === "charging") reset(false);
  }

  function begin() {
    batch(() => {
      phase.set("charging");
    });
  }

  function charge(distance: number) {
    const next = Math.max(0, Math.min(maxPull, distance));
    const previous = winding;
    winding = wind(next);

    if (winding.locks > previous.locks) {
      playLock();
      Haptics.impact("rigid");
    } else if (next === maxPull && pull < maxPull) {
      playMaxPull();
      Haptics.impact("medium");
    } else if (
      next > pull &&
      !winding.returning &&
      Math.floor(pull / 25) !== Math.floor(next / 25)
    ) {
      playTick();
      Haptics.selection();
    }

    pull = next;
    const nextCar = windUp(winding.origin, pull, steer);
    batch(() => {
      originPose.set(winding.origin);
      carPose.set(nextCar);
      locks.set(winding.locks);
      returning.set(winding.returning);
      pullAmount.set(pull);
    });
  }

  function finish(delta: number, activeFailure: Failure) {
    stopLoop();
    updateRoll(0);
    const crossed = !activeFailure && delta > 0;
    const currentKey = currentRecordKey();

    batch(() => {
      scoreDelta.set(delta);
      phase.set("result");
      if (crossed && delta < bestRecord()) {
        bestRecord.set(delta);
        void saveBestRecord(currentKey, delta);
        if (!reduceMotion()) {
          bestPulse.timing(1.13, { duration: 170, easing: Easing.out(Easing.cubic) });
          setTimeout(() => {
            bestPulse.timing(1, { duration: 250, easing: Easing.inOut(Easing.cubic) });
          }, 170);
        }
      }
    });

    playFinish(crossed);
    Haptics.notification(crossed ? "success" : activeFailure ? "error" : "warning");
  }

  function startDrop(delta: number) {
    const dropStart = performance.now();
    const stepDrop = (now: number) => {
      const progress = reduceMotion() ? 1 : Math.min(1, Math.max(0, now - dropStart) / 480);
      fallProgress.set(progress);
      if (progress < 1) {
        rafId = requestAnimationFrame(stepDrop);
      } else {
        finish(delta, "drop");
      }
    };
    stepDrop(dropStart);
  }

  function fire() {
    stopLoop();
    if (!winding.stored && !winding.active) {
      reset(false);
      return;
    }
    drag = undefined;
    pushing = false;
    phase.set("rolling");

    const tune = activeTuning(setup());
    const sample = launch(carPose(), pull, winding, winding.origin.target, tune);
    const launchTime = performance.now();
    playLaunch();
    Haptics.impact("light");

    const stepRoll = (now: number) => {
      const motion = sample(Math.max(0, now - launchTime));
      const delta = distancePastLine(motion.car, winding.origin.target);

      batch(() => {
        carPose.set(motion.car);
        failure.set(motion.failure);
        scoreDelta.set(delta);
      });
      updateRoll(motion.speed);

      if (motion.failure === "drop") {
        startDrop(delta);
        return;
      }
      if (motion.done) {
        finish(delta, motion.failure);
      } else {
        rafId = requestAnimationFrame(stepRoll);
      }
    };
    stepRoll(launchTime);
  }

  function moveWithKeys(now: number) {
    const elapsed = Math.max(0, now - keyLastTime);
    keyLastTime += elapsed;
    charge(pull + (elapsed * maxPull) / (pushing ? -420 : 1200));
  }

  function stepKeyWind(now: number) {
    if (phase() !== "charging" || drag) {
      rafId = 0;
      return;
    }
    moveWithKeys(now);
    rafId = requestAnimationFrame(stepKeyWind);
  }

  function handleStartDrag(e: GestureResponderEvent): boolean {
    if (phase() !== "ready" || garageOpen() || helpOpen()) return false;
    const { width, start: baseline, lane, scale } = layout();
    const s = startPose();
    if (
      Math.abs(e.locationX - width / 2) > lane / 2 ||
      e.locationY < baseline - (s.y + carLength + 60) * scale
    ) {
      return false;
    }
    return true;
  }

  function handleGrantDrag(e: GestureResponderEvent): boolean {
    if (isDesktop) stageRef?.focus();
    drag = { x: e.pageX, y: e.pageY };
    begin();
    return true;
  }

  function handleMoveDrag(e: GestureResponderEvent) {
    if (!drag) return;
    const { scale } = layout();
    steer = (drag.x - e.pageX) / (scale * 1200);
    charge((e.pageY - drag.y) / scale);
  }

  function handleReleaseDrag(e: GestureResponderEvent) {
    if (!drag) return;
    handleMoveDrag(e);
    fire();
  }

  function handleKeyDown(e: KeyEvent) {
    if (garageOpen() || helpOpen()) return;
    const code = e.code || e.key;

    if (code === "Escape" || e.key === "Escape") {
      cancel();
      return;
    }

    if (
      phase() === "charging" &&
      !drag &&
      (code === "ArrowLeft" ||
        code === "ArrowRight" ||
        code === "ArrowUp" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight" ||
        e.key === "ArrowUp")
    ) {
      moveWithKeys(performance.now());
      if (code === "ArrowUp" || e.key === "ArrowUp") {
        pushing = true;
      } else {
        const left = code === "ArrowLeft" || e.key === "ArrowLeft";
        steer = carPose().angle - winding.origin.angle + (left ? -0.02 : 0.02);
      }
      return;
    }

    if (code === "Space" || e.key === " ") {
      if (e.repeat) return;
      if (phase() === "result") {
        reset(true);
        return;
      }
      if (phase() !== "ready") return;
      begin();
      keyLastTime = performance.now();
      rafId = requestAnimationFrame(stepKeyWind);
    }
  }

  function handleKeyUp(e: KeyEvent) {
    if (phase() !== "charging" || drag) return;
    const code = e.code || e.key;
    if (code === "ArrowUp" || e.key === "ArrowUp" || code === "Space" || e.key === " ") {
      moveWithKeys(performance.now());
      pushing = false;
      if (code === "Space" || e.key === " ") {
        fire();
      }
    }
  }

  function openGarage() {
    cancel();
    garageOpen.set(true);
  }

  function openHelp() {
    cancel();
    helpOpen.set(true);
  }

  function applyGarageSave(next: GarageSetup) {
    setup.set(next);
    garageOpen.set(false);
    void saveGarageSetup(next);
    void refreshBest(next);
    focusStage();
  }

  // Bootstrap assets, audio, saved setup, and best score.
  void loadLiveryTemplates();
  void initAudio();
  void loadGarageSetup().then((loaded) => {
    setup.set(loaded);
    return refreshBest(loaded);
  });

  // Cancel any held charge if the window loses focus or the app backgrounds on iOS.
  const stopFocusWatch = isDesktop
    ? win.on("focusChange", ({ focused }) => {
        if (!focused) cancel();
      })
    : undefined;

  let lastLifecycle = lifecycle();
  effect(() => {
    const next = lifecycle();
    if (lastLifecycle === "active" && next !== "active") {
      untracked(cancel);
    }
    lastLifecycle = next;
  });

  // Cancel an active charge on Android back press instead of leaving the app.
  BackHandler.on("press", () => {
    if (phase() === "charging") {
      cancel();
      return true;
    }
    return false;
  });

  // Keep native desktop menu bar in sync.
  if (isDesktop) {
    effect(() => {
      const soundOn = soundEnabled();
      Menu.setApplicationMenu([
        {
          label: "游戏",
          submenu: [
            {
              label: "重新开始",
              shortcut: "mod+n",
              onSelect: () => reset(phase() === "result"),
            },
            {
              label: "打开车库…",
              shortcut: "mod+,",
              onSelect: openGarage,
            },
            { type: "separator" },
            {
              label: "音效",
              shortcut: "mod+shift+m",
              checked: soundOn,
              onSelect: toggleSound,
            },
            {
              label: "玩法说明",
              shortcut: "mod+/",
              onSelect: openHelp,
            },
          ],
        },
      ]);
    });
  }

  focusStage();

  cleanup(() => {
    stopLoop();
    stopFocusWatch?.();
    disposeAudio();
  });

  // Responsive metrics for macOS desktop, iPhone portrait/landscape, and iPad
  const portraitPhone = () => size().width <= 600 && size().height > size().width;
  const landscapeShort = () => size().height <= 460;
  const topChromeHeight = () => (isDesktop ? Math.max(38, win.titleBar().height || 38) : 0);
  const headerTop = () =>
    isDesktop
      ? topChromeHeight() + 6
      : Math.max(size().height * 0.032, safeArea().top + (landscapeShort() ? 4 : 8));
  const baseEdge = () =>
    landscapeShort() ? 12 : Math.max(14, Math.min(62, size().width * 0.036));
  const leftEdge = () => Math.max(baseEdge(), safeArea().left + 12);
  const rightEdge = () => Math.max(baseEdge(), safeArea().right + 12);
  const compactHeader = () => size().width <= 750 || size().height <= 530;
  const buttonHeight = () => (compactHeader() ? 40 : 48);
  const showCarIcon = () => size().width >= 370 && !landscapeShort();

  const showingResult = () => phase() === "rolling" || phase() === "result";
  const aiming = () => phase() === "charging";
  const lift = () =>
    aiming() && returning() && !reduceMotion() ? Math.min(1, pullAmount() / 65) : 0;

  const spriteUrl = () => {
    const s = setup();
    return liveryUrl(s.model, s.paint, s.number);
  };

  const bestText = () => (Number.isFinite(bestRecord()) ? millimeters(bestRecord()) : "—");

  const scoreInfo = () => {
    const fail = failure();
    const delta = scoreDelta();
    const crossed = delta > 0;
    const color = fail ? "#a1281b" : crossed ? "#086349" : "#22334c";
    const statusText = fail
      ? fail === "side"
        ? "冲出赛道"
        : "掉下桌了"
      : crossed
        ? "已越线"
        : delta === 0
          ? "压线，未越过"
          : "还差";
    const showDistance = fail === null && delta !== 0;
    return {
      color,
      statusText,
      distanceText: showDistance ? millimeters(delta) : "",
      showUnit: showDistance,
    };
  };

  const windBadgePos = () => {
    const { width, scale, start: baseline } = layout();
    const c = carPose();
    const s = startPose();
    const nose = c.x + Math.sin(c.angle) * carLength;
    const side = s.x > 0 ? -1 : 1;
    return {
      left: width / 2 + (nose + side * carLength * 0.52) * scale,
      top: baseline - (c.y + carLength) * scale,
    };
  };

  const windBadgeColor = () => {
    const surf = setup().surface;
    if (returning()) {
      if (surf === "felt") return "#fff187";
      if (surf === "ice") return "#064736";
      return "#075e48";
    }
    return surf === "felt" ? "#fff9e9" : "#25354c";
  };

  const hintColor = () => (setup().surface === "felt" ? "#fff9e9" : "#202d41");

  const logoWidth = () => {
    if (portraitPhone()) return Math.min(size().width * 0.57, size().height * 0.27);
    if (landscapeShort()) return Math.min(size().width * 0.28, 220);
    return Math.min(size().width * 0.33, size().height * 0.39, 400);
  };

  const logoTop = () =>
    portraitPhone() ? headerTop() + buttonHeight() + 14 : headerTop() - 4;

  const scoreTop = () =>
    portraitPhone() ? headerTop() + buttonHeight() + 14 : headerTop();

  const retryTop = () => {
    const target = size().height * 0.75;
    const maxTop = size().height - safeArea().bottom - 68;
    return Math.min(target, maxTop);
  };

  const pillShadow = "0 3px 0 #dbbd95, 0 5px 8px #77390935";
  const pillActiveShadow = "0 1px 0 #dbbd95";

  return (
    <View
      ref={stageRef}
      testID="game-stage"
      focusable={isDesktop}
      captureKeys={garageOpen() || helpOpen() ? "none" : ["space", "up", "left", "right", "escape"]}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={cancel}
      onLayout={({ bounds }) => {
        if (bounds.size.width > 0 && bounds.size.height > 0) {
          size.set({ width: bounds.size.width, height: bounds.size.height });
        }
      }}
      style={{
        flex: 1,
        overflow: "hidden",
        backgroundColor: "#ecba81",
      }}
    >
      {/* Tabletop texture + props layer, camera-tracked */}
      <DeskScene
        surface={setup().surface}
        layout={layout()}
        camera={camera()}
        hideMemo={showingResult() && portraitPhone()}
      />

      {/* Interactive track & car canvas */}
      <TrackCanvas
        layout={layout()}
        camera={camera()}
        surface={setup().surface}
        spriteUrl={spriteUrl()}
        pose={carPose()}
        origin={originPose()}
        aiming={aiming()}
        launched={showingResult()}
        failure={failure()}
        fall={fallProgress()}
        lift={lift()}
        cursor={phase() === "charging" ? "grabbing" : phase() === "ready" ? "grab" : "default"}
        onStartDrag={handleStartDrag}
        onGrantDrag={handleGrantDrag}
        onMoveDrag={handleMoveDrag}
        onReleaseDrag={handleReleaseDrag}
        onCancelDrag={cancel}
      />

      {/* macOS hidden title bar drag region */}
      <If when={isDesktop}>
        <View
          desktop={{ windowDrag: true }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: topChromeHeight(),
          }}
        />
      </If>

      {/* Top HUD bar */}
      <View
        style={{
          position: "absolute",
          top: headerTop(),
          left: leftEdge(),
          right: rightEdge(),
          height: buttonHeight(),
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          pointerEvents: "box-none",
        }}
      >
        {/* Best score pill */}
        <View
          testID="best-pill"
          accessibilityLabel="最佳成绩"
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            height: buttonHeight(),
            paddingHorizontal: compactHeader() ? 10 : 18,
            gap: compactHeader() ? 5 : 8,
            borderRadius: 9999,
            backgroundColor: "#fff9e9",
            boxShadow: pillShadow,
            scale: bestPulse,
          }}
        >
          <TrophyIcon size={compactHeader() ? 20 : 27} />
          <If when={!landscapeShort()}>
            <Text
              style={{
                fontSize: compactHeader() ? 13 : 16,
                fontWeight: "700",
                color: "#202d41",
              }}
            >
              最佳
            </Text>
          </If>
          <Text
            testID="best-value"
            style={{
              fontSize: compactHeader() ? 16 : 22,
              fontWeight: "900",
              color: "#202d41",
              fontVariant: ["tabular-nums"],
            }}
          >
            {bestText()}
          </Text>
          <Text
            style={{
              fontSize: compactHeader() ? 11 : 14,
              fontWeight: "700",
              color: "#202d41",
              marginLeft: -2,
            }}
          >
            mm
          </Text>
        </View>

        {/* Right navigation buttons */}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: compactHeader() ? 7 : 12,
            pointerEvents: "box-none",
          }}
        >
          <If when={phase() === "ready" || phase() === "result"}>
            <Button
              testID="garage-button"
              accessibilityLabel="车库"
              onPress={openGarage}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                height: buttonHeight(),
                paddingHorizontal: compactHeader() ? 12 : 17,
                gap: 6,
                borderRadius: 9999,
                backgroundColor: "#fff9e9",
                boxShadow: pillShadow,
                cursor: "pointer",
              }}
              activeStyle={{ translate: [0, 2], boxShadow: pillActiveShadow }}
            >
              <If when={showCarIcon()}>
                <CarIcon size={compactHeader() ? 19 : 23} color="#202d41" />
              </If>
              <Text
                style={{
                  fontSize: compactHeader() ? 14 : 16,
                  fontWeight: "700",
                  color: "#202d41",
                }}
              >
                车库
              </Text>
            </Button>
          </If>

          <Button
            testID="sound-button"
            accessibilityLabel="音效"
            selected={soundEnabled()}
            onPress={toggleSound}
            style={{
              width: buttonHeight(),
              height: buttonHeight(),
              borderRadius: 9999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#fff9e9",
              boxShadow: pillShadow,
              cursor: "pointer",
            }}
            activeStyle={{ translate: [0, 2], boxShadow: pillActiveShadow }}
          >
            <SoundIcon enabled={soundEnabled()} size={compactHeader() ? 20 : 24} color="#202d41" />
          </Button>

          <Button
            testID="help-button"
            accessibilityLabel="玩法说明"
            onPress={openHelp}
            style={{
              width: buttonHeight(),
              height: buttonHeight(),
              borderRadius: 9999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#fff9e9",
              boxShadow: pillShadow,
              cursor: "pointer",
            }}
            activeStyle={{ translate: [0, 2], boxShadow: pillActiveShadow }}
          >
            <HelpIcon size={compactHeader() ? 20 : 24} color="#202d41" />
          </Button>
        </View>
      </View>

      {/* Center Logo (hidden while result banner is shown) */}
      <If when={!showingResult()}>
        <View
          style={{
            position: "absolute",
            top: logoTop(),
            left: 0,
            right: 0,
            alignItems: "center",
            pointerEvents: "none",
          }}
        >
          <Image
            src={logoSvg}
            accessibilityLabel="Just Over"
            style={{
              width: logoWidth(),
              height: logoWidth() * (104 / 440),
              objectFit: "contain",
              filter: "drop-shadow(0 4px 2px #7b471e40)",
            }}
          />
        </View>
      </If>

      {/* Floating wheel-lock wind counter next to car */}
      <If when={aiming() && locks() > 0}>
        <View
          testID="wind-badge"
          style={{
            position: "absolute",
            left: windBadgePos().left - 28,
            top: windBadgePos().top - 14,
            flexDirection: "row",
            alignItems: "center",
            gap: 3,
            pointerEvents: "none",
          }}
        >
          <LockIcon size={18} color={windBadgeColor()} />
          <Text
            style={{
              fontSize: Math.max(14, Math.min(20, size().height * 0.022)),
              fontWeight: "800",
              color: windBadgeColor(),
              fontVariant: ["tabular-nums"],
              textShadow: setup().surface === "felt" ? "0 1px 2px #001f1c" : undefined,
            }}
          >
            {`×${locks()}`}
          </Text>
        </View>
      </If>

      {/* Ready pull-back hint */}
      <If when={phase() === "ready"}>
        <View
          testID="ready-hint"
          style={{
            position: "absolute",
            top: size().height * 0.76,
            left: 0,
            right: 0,
            alignItems: "center",
            pointerEvents: "none",
          }}
        >
          <View style={{ translate: [startPose().x * layout().scale, 0], marginBottom: 8 }}>
            <HintArrowIcon
              height={Math.max(26, Math.min(48, size().height * 0.055))}
              color={hintColor()}
            />
          </View>
          <Text
            style={{
              fontSize: portraitPhone()
                ? Math.min(size().width * 0.04, 16)
                : Math.max(14, Math.min(22, size().height * 0.023)),
              fontWeight: "700",
              letterSpacing: portraitPhone() ? 0 : 1,
              lineHeight: portraitPhone()
                ? 24
                : Math.max(22, Math.min(34, size().height * 0.036)),
              textAlign: "center",
              color: hintColor(),
              textShadow: setup().surface === "felt" ? "0 1px 2px #001f1c" : undefined,
            }}
          >
            {"下拉蓄力，上推锁轮\n松手发车"}
          </Text>
        </View>
      </If>

      {/* Live / Final Score Banner */}
      <If when={showingResult()}>
        <View
          style={{
            position: "absolute",
            top: scoreTop(),
            left: 0,
            right: 0,
            alignItems: "center",
            pointerEvents: "none",
          }}
        >
          <View
            testID="score-banner"
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              gap: 6,
              backgroundColor: "#fff9e9",
              paddingTop: compactHeader() ? 3 : 5,
              paddingBottom: compactHeader() ? 5 : 7,
              paddingHorizontal: compactHeader() ? 14 : 20,
              borderRadius: 16,
              boxShadow: "0 3px 8px #2d1b0f30",
            }}
          >
            <Text
              testID="score-status"
              style={{
                fontSize: portraitPhone()
                  ? Math.min(size().width * 0.058, size().height * 0.028)
                  : Math.max(18, Math.min(32, size().height * 0.033)),
                fontWeight: "800",
                color: scoreInfo().color,
              }}
            >
              {scoreInfo().statusText}
            </Text>
            <If when={scoreInfo().showUnit}>
              <>
                <Text
                  testID="score-distance"
                  style={{
                    fontSize: portraitPhone()
                      ? Math.min(size().width * 0.09, size().height * 0.044)
                      : Math.max(24, Math.min(46, size().height * 0.05)),
                    fontWeight: "900",
                    color: scoreInfo().color,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {scoreInfo().distanceText}
                </Text>
                <Text
                  style={{
                    fontSize: portraitPhone()
                      ? Math.min(size().width * 0.052, size().height * 0.026)
                      : Math.max(16, Math.min(30, size().height * 0.031)),
                    fontWeight: "800",
                    color: scoreInfo().color,
                  }}
                >
                  mm
                </Text>
              </>
            </If>
          </View>
        </View>
      </If>

      {/* Retry button after car stops */}
      <If when={phase() === "result"}>
        <View
          style={{
            position: "absolute",
            top: retryTop(),
            left: 0,
            right: 0,
            alignItems: "center",
            pointerEvents: "box-none",
          }}
        >
          <Button
            testID="retry-button"
            onPress={() => {
              Haptics.impact("light");
              reset(true);
            }}
            style={{
              height: Math.max(44, Math.min(58, size().height * 0.062)),
              paddingHorizontal: landscapeShort() ? 28 : 40,
              borderRadius: 9999,
              backgroundColor: "#22334c",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 4px 0 #0d1829, 0 6px 12px #5127004d",
              cursor: "pointer",
            }}
            activeStyle={{ translate: [0, 2], boxShadow: "0 1px 0 #0d1829" }}
          >
            <Text style={{ fontSize: landscapeShort() ? 16 : 18, fontWeight: "700", color: "#ffffff" }}>
              再来一次
            </Text>
          </Button>
        </View>
      </If>

      {/* Garage customization modal */}
      <GarageDialog
        open={garageOpen()}
        setup={setup()}
        onClose={() => {
          garageOpen.set(false);
          focusStage();
        }}
        onSave={applyGarageSave}
      />

      {/* Rules / Help modal */}
      <HelpDialog
        open={helpOpen()}
        onClose={() => {
          helpOpen.set(false);
          focusStage();
        }}
      />
    </View>
  );
}

mount(() => (
  <Window id="main">
    <JustOverApp />
  </Window>
));
