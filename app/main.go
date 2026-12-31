package main

import (
	"fmt"
	"log"
	"math"
	"runtime"
	"time"

	"github.com/egoist/mygo"
	_ "github.com/egoist/mygo/plugins/automation"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

type gamePhase string

const (
	phaseReady    gamePhase = "ready"
	phaseCharging gamePhase = "charging"
	phaseRolling  gamePhase = "rolling"
	phaseResult   gamePhase = "result"
)

type dragState struct {
	x float64
	y float64
}

type scoreDisplay struct {
	color        s.Color
	statusText   string
	distanceText string
	showUnit     bool
}

type JustOverApp struct {
	isMobile bool
	assets   *AssetBank
	sound    *SoundBank

	setup        *ui.Signal[GarageSetup]
	bestRecord   *ui.Signal[float64]
	soundEnabled *ui.Signal[bool]
	phase        *ui.Signal[gamePhase]
	locks        *ui.Signal[int]
	returning    *ui.Signal[bool]
	scoreDisp    *ui.Signal[scoreDisplay]
	windPos      *ui.Signal[ui.Point]
	startX       *ui.Signal[float64]

	garageOpen *ui.Signal[bool]
	helpOpen   *ui.Signal[bool]

	// Mutable simulation state rendered directly in stageEl.Draw without layout passes.
	startPose    Start
	winder       *Winder
	winding      WindingState
	carPose      Pose
	pull         float64
	steer        float64
	failure      Failure
	fallProgress float64
	scoreDelta   float64
	pushing      bool
	keyLastTime  time.Time
	drag         *dragState
	rollSampler  func(elapsedMs float64) MotionFrame
	launchTime   time.Time
	dropping     bool
	dropStart    time.Time
	dropDelta    float64

	ctx           *ui.Context
	stageEl       ui.Element
	frameLoop     *ui.FrameLoop
	bestScale     *ui.Animated
	soundMenuItem *mygo.MenuItem
}

func newJustOverApp(assets *AssetBank) *JustOverApp {
	isMobile := runtime.GOOS == "ios" || runtime.GOOS == "android"
	initialSetup := LoadGarageSetup()
	initialBest := LoadBestRecord(RecordKeyFor(initialSetup.Surface, initialSetup.Model))
	initialSound := LoadSoundEnabled()

	start := NewStart()
	winder := NewWinder(start)
	winding := winder.Update(0)

	return &JustOverApp{
		isMobile:     isMobile,
		assets:       assets,
		sound:        NewSoundBank(initialSound),
		setup:        ui.NewSignal(initialSetup),
		bestRecord:   ui.NewSignal(initialBest),
		soundEnabled: ui.NewSignal(initialSound),
		phase:        ui.NewSignal(phaseReady),
		locks:        ui.NewSignal(0),
		returning:    ui.NewSignal(false),
		scoreDisp:    ui.NewSignal(scoreDisplay{}),
		windPos:      ui.NewSignal(ui.Point{}),
		startX:       ui.NewSignal(start.X),
		garageOpen:   ui.NewSignal(false),
		helpOpen:     ui.NewSignal(false),
		startPose:    start,
		winder:       winder,
		winding:      winding,
		carPose:      start.Pose,
	}
}

func (a *JustOverApp) windowSize() ui.Size {
	if a.ctx != nil {
		sz := a.ctx.Size().Peek()
		if sz.Width > 0 && sz.Height > 0 {
			return sz
		}
	}
	if a.isMobile {
		return ui.Size{Width: 393, Height: 852}
	}
	return ui.Size{Width: 1080, Height: 780}
}

func (a *JustOverApp) reduceMotion() bool {
	if a.ctx == nil {
		return false
	}
	return a.ctx.Preferences().ReduceMotion
}

func (a *JustOverApp) currentLayout() TrackLayout {
	sz := a.windowSize()
	return ComputeLayout(float64(sz.Width), float64(sz.Height))
}

func (a *JustOverApp) repaintStage() {
	if a.stageEl.Valid() {
		a.stageEl.Repaint()
	}
}

func (a *JustOverApp) focusStage() {
	if a.isMobile || !a.stageEl.Valid() {
		return
	}
	a.stageEl.Focus(ui.FocusOptions{NoRing: true})
}

func (a *JustOverApp) stopLoop() {
	if a.frameLoop != nil {
		a.frameLoop.Stop()
	}
}

func (a *JustOverApp) startLoop() {
	if a.frameLoop != nil {
		a.frameLoop.Start()
	}
}

func (a *JustOverApp) updateWindBadgePos() {
	if a.winding.Locks == 0 {
		return
	}
	l := a.currentLayout()
	nose := a.carPose.X + math.Sin(a.carPose.Angle)*CarLength
	side := 1.0
	if a.startPose.X > 0 {
		side = -1.0
	}
	a.windPos.Set(ui.Point{
		X: float32(l.Width/2 + (nose+side*CarLength*0.52)*l.Scale),
		Y: float32(l.Start - (a.carPose.Y+CarLength)*l.Scale),
	})
}

func (a *JustOverApp) computeScoreDisplay(delta float64, fail Failure) scoreDisplay {
	crossed := delta > 0
	col := s.Hex("#22334c")
	status := "还差"
	if fail != FailureNone {
		col = s.Hex("#a1281b")
		if fail == FailureSide {
			status = "冲出赛道"
		} else {
			status = "掉下桌了"
		}
	} else if crossed {
		col = s.Hex("#086349")
		status = "已越线"
	} else if delta == 0 {
		status = "压线，未越过"
	}
	showDist := fail == FailureNone && delta != 0
	distText := ""
	if showDist {
		distText = Millimeters(delta)
	}
	return scoreDisplay{
		color:        col,
		statusText:   status,
		distanceText: distText,
		showUnit:     showDist,
	}
}

func (a *JustOverApp) reset(fromResult bool) {
	a.stopLoop()
	a.sound.UpdateRoll(0)
	curSetup := a.setup.Peek()
	nextStart := a.startPose
	if fromResult {
		nextStart = NewStart()
		if curSetup.Shuffle {
			curSetup.Surface = PickNextSurface(curSetup.Surface)
			a.setup.Set(curSetup)
			SaveGarageSetup(curSetup)
			a.bestRecord.Set(LoadBestRecord(RecordKeyFor(curSetup.Surface, curSetup.Model)))
		}
	}

	a.startPose = nextStart
	a.winder = NewWinder(nextStart)
	a.winding = a.winder.Update(0)
	a.carPose = nextStart.Pose
	a.pull = 0
	a.steer = 0
	a.failure = FailureNone
	a.fallProgress = 0
	a.scoreDelta = 0
	a.pushing = false
	a.drag = nil
	a.rollSampler = nil
	a.dropping = false

	a.startX.Set(nextStart.X)
	a.locks.Set(0)
	a.returning.Set(false)
	a.phase.Set(phaseReady)
	a.repaintStage()
	a.focusStage()
}

func (a *JustOverApp) cancel() {
	if a.phase.Peek() == phaseCharging {
		a.reset(false)
	}
}

func (a *JustOverApp) begin() {
	a.phase.Set(phaseCharging)
	a.repaintStage()
}

func (a *JustOverApp) charge(distance float64) {
	next := max(0.0, min(MaxPull, distance))
	prev := a.winding
	a.winding = a.winder.Update(next)

	if a.winding.Locks > prev.Locks {
		a.sound.PlayLock()
		mygo.Haptics.Heavy()
	} else if next == MaxPull && a.pull < MaxPull {
		a.sound.PlayMaxPull()
		mygo.Haptics.Medium()
	} else if next > a.pull && !a.winding.Returning && math.Floor(a.pull/25) != math.Floor(next/25) {
		a.sound.PlayTick()
		mygo.Haptics.Selection()
	}

	a.pull = next
	a.carPose = WindUp(a.winding.Origin.Pose, a.pull, a.steer)
	a.locks.Set(a.winding.Locks)
	a.returning.Set(a.winding.Returning)
	a.updateWindBadgePos()
	a.repaintStage()
}

func (a *JustOverApp) finish(delta float64, activeFailure Failure) {
	a.stopLoop()
	a.sound.UpdateRoll(0)
	a.failure = activeFailure
	a.scoreDelta = delta
	a.scoreDisp.Set(a.computeScoreDisplay(delta, activeFailure))
	a.phase.Set(phaseResult)
	a.repaintStage()

	crossed := activeFailure == FailureNone && delta > 0
	if crossed && delta < a.bestRecord.Peek() {
		a.bestRecord.Set(delta)
		cur := a.setup.Peek()
		SaveBestRecord(RecordKeyFor(cur.Surface, cur.Model), delta)
		if !a.reduceMotion() && a.bestScale != nil && a.ctx != nil {
			a.bestScale.Set(1.13)
			a.ctx.After(170*time.Millisecond, func() {
				a.bestScale.Set(1.0)
			})
		}
	}

	a.sound.PlayFinish(crossed)
	if crossed {
		mygo.Haptics.Success()
	} else if activeFailure != FailureNone {
		mygo.Haptics.Error()
	} else {
		mygo.Haptics.Warning()
	}
}

func (a *JustOverApp) fire() {
	a.stopLoop()
	if a.winding.Stored == 0 && a.winding.Active == 0 {
		a.reset(false)
		return
	}
	a.drag = nil
	a.pushing = false
	a.dropping = false
	cur := a.setup.Peek()
	tune := ComputeTuning(cur.Surface, cur.Model)
	a.rollSampler = Launch(a.carPose, a.pull, a.winding, a.winding.Origin.Target, tune)
	a.launchTime = time.Now()
	a.phase.Set(phaseRolling)
	a.sound.PlayLaunch()
	mygo.Haptics.Light()

	// Evaluate frame 0 immediately so score banner populates cleanly.
	a.stepRolling(a.launchTime)
	if a.phase.Peek() == phaseRolling {
		a.startLoop()
	}
}

func (a *JustOverApp) stepRolling(now time.Time) bool {
	if a.dropping {
		var progress float64
		if a.reduceMotion() {
			progress = 1
		} else {
			elapsedMs := max(0.0, float64(now.Sub(a.dropStart).Microseconds())/1000.0)
			progress = min(1.0, elapsedMs/480.0)
		}
		a.fallProgress = progress
		a.repaintStage()
		if progress >= 1 {
			a.dropping = false
			a.finish(a.dropDelta, FailureDrop)
			return false
		}
		return true
	}

	if a.rollSampler == nil {
		return false
	}
	elapsedMs := max(0.0, float64(now.Sub(a.launchTime).Microseconds())/1000.0)
	motion := a.rollSampler(elapsedMs)
	delta := DistancePastLine(motion.Car, a.winding.Origin.Target)

	a.carPose = motion.Car
	a.failure = motion.Failure
	a.scoreDelta = delta
	a.scoreDisp.Set(a.computeScoreDisplay(delta, motion.Failure))
	a.sound.UpdateRoll(motion.Speed)
	a.repaintStage()

	if motion.Failure == FailureDrop {
		a.sound.UpdateRoll(0)
		a.dropping = true
		a.dropStart = now
		a.dropDelta = delta
		return a.stepRolling(now)
	}
	if motion.Done {
		a.finish(delta, motion.Failure)
		return false
	}
	return true
}

func (a *JustOverApp) moveWithKeys(now time.Time) {
	elapsedMs := max(0.0, float64(now.Sub(a.keyLastTime).Microseconds())/1000.0)
	a.keyLastTime = now
	denom := 1200.0
	if a.pushing {
		denom = -420.0
	}
	a.charge(a.pull + (elapsedMs*MaxPull)/denom)
}

func (a *JustOverApp) toggleSound() {
	next := !a.soundEnabled.Peek()
	a.soundEnabled.Set(next)
	a.sound.SetEnabled(next)
	SaveSoundEnabled(next)
	if a.soundMenuItem != nil {
		a.soundMenuItem.SetChecked(next)
	}
}

func (a *JustOverApp) openGarage() {
	a.cancel()
	a.helpOpen.Set(false)
	a.garageOpen.Set(true)
}

func (a *JustOverApp) openHelp() {
	a.cancel()
	a.garageOpen.Set(false)
	a.helpOpen.Set(true)
}

func (a *JustOverApp) applyGarageSave(next GarageSetup) {
	clean := sanitizeGarage(next)
	a.setup.Set(clean)
	a.garageOpen.Set(false)
	SaveGarageSetup(clean)
	a.bestRecord.Set(LoadBestRecord(RecordKeyFor(clean.Surface, clean.Model)))
	a.repaintStage()
	a.focusStage()
}

func (a *JustOverApp) handlePointer(ev ui.PointerEvent) {
	switch ev.Kind {
	case ui.PointerPress:
		if ev.Button != 0 || a.phase.Peek() != phaseReady || a.garageOpen.Peek() || a.helpOpen.Peek() {
			return
		}
		l := a.currentLayout()
		if math.Abs(float64(ev.X)-l.Width/2) > l.Lane/2 ||
			float64(ev.Y) < l.Start-(a.startPose.Y+CarLength+60)*l.Scale {
			return
		}
		a.focusStage()
		a.drag = &dragState{x: float64(ev.Window.X), y: float64(ev.Window.Y)}
		a.begin()
	case ui.PointerMove:
		if a.drag == nil {
			return
		}
		l := a.currentLayout()
		a.steer = (a.drag.x - float64(ev.Window.X)) / (l.Scale * 1200)
		a.charge((float64(ev.Window.Y) - a.drag.y) / l.Scale)
	case ui.PointerRelease:
		if a.drag == nil {
			return
		}
		l := a.currentLayout()
		a.steer = (a.drag.x - float64(ev.Window.X)) / (l.Scale * 1200)
		a.charge((float64(ev.Window.Y) - a.drag.y) / l.Scale)
		a.fire()
	case ui.PointerCancel:
		if a.drag != nil {
			a.cancel()
		}
	}
}

func (a *JustOverApp) handleKeyDown(ev ui.KeyEvent) bool {
	if a.garageOpen.Peek() || a.helpOpen.Peek() {
		return false
	}
	if ev.Mods != 0 {
		return false
	}
	switch ev.Key {
	case ui.KeyEscape:
		if a.phase.Peek() == phaseCharging {
			a.cancel()
			return true
		}
		return false
	case ui.KeyUp, ui.KeyLeft, ui.KeyRight:
		if a.phase.Peek() != phaseCharging || a.drag != nil {
			return false
		}
		a.moveWithKeys(time.Now())
		switch ev.Key {
		case ui.KeyUp:
			a.pushing = true
		case ui.KeyLeft:
			a.steer = a.carPose.Angle - a.winding.Origin.Angle - 0.02
		case ui.KeyRight:
			a.steer = a.carPose.Angle - a.winding.Origin.Angle + 0.02
		}
		return true
	case ui.KeySpace:
		if ev.Repeat {
			return true
		}
		switch a.phase.Peek() {
		case phaseResult:
			a.reset(true)
			return true
		case phaseReady:
			a.begin()
			a.keyLastTime = time.Now()
			a.startLoop()
			return true
		}
		return true
	}
	return false
}

func (a *JustOverApp) handleKeyUp(ev ui.KeyEvent) bool {
	if a.phase.Peek() != phaseCharging || a.drag != nil {
		return false
	}
	if ev.Key == ui.KeyUp || ev.Key == ui.KeySpace {
		a.moveWithKeys(time.Now())
		a.pushing = false
		if ev.Key == ui.KeySpace {
			a.fire()
		}
		return true
	}
	return false
}

func (a *JustOverApp) sceneSnapshot(r ui.Rect) SceneState {
	cur := a.setup.Peek()
	layout := ComputeLayout(float64(r.W), float64(r.H))
	redMotion := a.reduceMotion()
	cam := ComputeCamera(a.carPose, a.winding.Origin, layout, redMotion)
	ph := a.phase.Peek()
	aiming := ph == phaseCharging
	launched := ph == phaseRolling || ph == phaseResult
	lift := 0.0
	if aiming && a.winding.Returning && !redMotion {
		lift = min(1.0, a.pull/65.0)
	}
	portraitPhone := layout.Width <= 600 && layout.Height > layout.Width
	return SceneState{
		Surface:       cur.Surface,
		Sprite:        a.assets.Livery(cur.Model, cur.Paint, cur.Number),
		Layout:        layout,
		Camera:        cam,
		Pose:          a.carPose,
		Origin:        a.winding.Origin,
		Aiming:        aiming,
		Launched:      launched,
		Failure:       a.failure,
		Fall:          a.fallProgress,
		Lift:          lift,
		HideMemo:      launched && portraitPhone,
		ReducedMotion: redMotion,
	}
}

func (a *JustOverApp) view() {
	c := ui.Current()
	a.ctx = c
	c.SetTheme(ui.LightTheme())
	winSize := c.Size()
	titleBar := c.TitleBar()
	safeArea := c.SafeArea()
	winActive := c.WindowActive()

	// Bleed the tabletop edge-to-edge under iOS/Android system bars; HUD and
	// dialogs individually inset by SafeArea.
	c.Root().Style(
		s.Padding(0),
		s.Background(func() s.Color {
			switch a.setup.Get().Surface {
			case SurfaceIce:
				return s.Hex("#a9d6ec")
			case SurfaceFelt:
				return s.Hex("#0e5e48")
			default:
				return s.Hex("#ecba81")
			}
		}),
	)

	ui.Effect(func() {
		if a.setup.Get().Surface == SurfaceFelt {
			mygo.SystemBars.SetStyle(mygo.BarStyleLight)
		} else {
			mygo.SystemBars.SetStyle(mygo.BarStyleDark)
		}
	})

	a.bestScale = ui.NewAnimated(float32(1), ui.Animation{
		Duration: 170 * time.Millisecond,
		Ease:     ui.EaseInOut,
	})

	a.frameLoop = ui.OnFrame(func(f ui.Frame) bool {
		switch a.phase.Peek() {
		case phaseCharging:
			if a.drag != nil {
				return false
			}
			a.moveWithKeys(f.Now)
			return true
		case phaseRolling:
			return a.stepRolling(f.Now)
		default:
			return false
		}
	})
	a.frameLoop.Stop()

	ui.Effect(func() {
		if !winActive.Get() {
			a.cancel()
		}
	})

	// Repaint stage when window resizes or setup changes.
	ui.Effect(func() {
		winSize.Get()
		a.setup.Get()
		a.repaintStage()
	})

	unsubSuspend := mygo.Power.OnSuspend(func() {
		a.cancel()
	})
	ui.OnCleanup(func() {
		a.stopLoop()
		unsubSuspend()
		a.sound.Close()
	})

	// Responsive metrics matching desktop & mobile proportions.
	portraitPhone := func() bool {
		sz := winSize.Get()
		return sz.Width <= 600 && sz.Height > sz.Width
	}
	landscapeShort := func() bool {
		return winSize.Get().Height <= 460
	}
	topChromeHeight := func() float32 {
		if a.isMobile {
			return 0
		}
		tb := titleBar.Get()
		if tb.Bottom > 0 {
			return max(38, tb.Bottom)
		}
		if tb.Height > 0 {
			return max(38, tb.Height)
		}
		return 38
	}
	headerTop := func() float32 {
		if !a.isMobile {
			return topChromeHeight() + 6
		}
		sz := winSize.Get()
		inset := safeArea.Get()
		pad := float32(8)
		if landscapeShort() {
			pad = 4
		}
		return max(sz.Height*0.032, inset.Top+pad)
	}
	baseEdge := func() float32 {
		if landscapeShort() {
			return 12
		}
		return max(14, min(62, winSize.Get().Width*0.036))
	}
	leftEdge := func() float32 { return max(baseEdge(), safeArea.Get().Left+12) }
	rightEdge := func() float32 { return max(baseEdge(), safeArea.Get().Right+12) }
	compactHeader := func() bool {
		sz := winSize.Get()
		return sz.Width <= 750 || sz.Height <= 530
	}
	buttonHeight := func() float32 {
		if compactHeader() {
			return 40
		}
		return 48
	}
	showCarIcon := func() bool {
		return winSize.Get().Width >= 370 && !landscapeShort()
	}
	showingResult := func() bool {
		p := a.phase.Get()
		return p == phaseRolling || p == phaseResult
	}
	aiming := func() bool {
		return a.phase.Get() == phaseCharging
	}
	logoWidth := func() float32 {
		sz := winSize.Get()
		if portraitPhone() {
			return min(sz.Width*0.57, sz.Height*0.27)
		}
		if landscapeShort() {
			return min(sz.Width*0.28, 220)
		}
		return min(sz.Width*0.33, min(sz.Height*0.39, 400))
	}
	logoTop := func() float32 {
		if portraitPhone() {
			return headerTop() + buttonHeight() + 14
		}
		return headerTop() - 4
	}
	scoreTop := func() float32 {
		if portraitPhone() {
			return headerTop() + buttonHeight() + 14
		}
		return headerTop()
	}
	retryTop := func() float32 {
		sz := winSize.Get()
		target := sz.Height * 0.75
		maxTop := sz.Height - safeArea.Get().Bottom - 68
		return min(target, maxTop)
	}

	pillStyle := s.Of(
		s.Radius(999),
		s.Background(s.Hex("#fff9e9")),
		s.Shadow(
			s.BoxShadow{Y: 3, Color: s.Hex("#dbbd95")},
			s.BoxShadow{Y: 5, Blur: 8, Color: s.Hex("#77390935")},
		),
	)
	pillBtnStyle := s.Of(
		pillStyle,
		s.Cursor(s.CursorPointer),
		s.Pressed(
			s.Y(2),
			s.Shadow(s.BoxShadow{Y: 1, Color: s.Hex("#dbbd95")}),
		),
	)

	ui.Box().Style(
		s.Width(s.Fill),
		s.Height(s.Fill),
		s.Overflow(s.Clip),
		s.Background(s.Hex("#ecba81")),
	).Children(func() {
		// Full-bleed interactive tabletop + track + car stage.
		stage := ui.Box().
			Ref(&a.stageEl).
			Key("game-stage").
			Label("回力车赛道，下拉蓄力，上推锁轮，松手发车").
			Focusable().
			TabStop(false).
			DragAxis(s.Horizontal, s.Vertical).
			Style(
				s.Position(s.Absolute),
				s.Top(0), s.Right(0), s.Bottom(0), s.Left(0),
				s.Cursor(func() s.CursorShape {
					switch a.phase.Get() {
					case phaseCharging:
						return s.CursorGrabbing
					case phaseReady:
						return s.CursorGrab
					default:
						return s.CursorDefault
					}
				}),
			).
			OnPointer(a.handlePointer).
			OnKey(a.handleKeyDown).
			OnKeyUp(a.handleKeyUp).
			OnFocus(func(in bool) {
				if !in {
					a.cancel()
				}
			}).
			Draw(func(p *ui.Painter, r ui.Rect) {
				drawScene(p, r, a.assets, a.sceneSnapshot(r))
			})
		_ = stage

		// Hidden macOS title bar drag region.
		if !a.isMobile {
			ui.Box().DragWindow().Style(
				s.Position(s.Absolute),
				s.Top(0), s.Left(0), s.Right(0),
				s.Height(func() s.Length { return s.Px(topChromeHeight()) }),
			)
		}

		// Top HUD bar.
		ui.Row().PassThrough(true).Style(
			s.Position(s.Absolute),
			s.Align(s.Center),
			s.Justify(s.SpaceBetween),
			s.Dynamic(func() s.Attr {
				return s.Of(
					s.Top(headerTop()),
					s.Left(leftEdge()),
					s.Right(rightEdge()),
					s.Height(buttonHeight()),
				)
			}),
		).Children(func() {
			// Best score pill.
			ui.Row().Key("best-pill").Label("最佳成绩").Style(
				pillStyle,
				s.Align(s.Center),
				s.Justify(s.Center),
				ui.LivePose(ui.AnimatedPose{Scale: a.bestScale}),
				s.Dynamic(func() s.Attr {
					bh := buttonHeight()
					if compactHeader() {
						return s.Of(s.Height(bh), s.Padding(0, 10), s.Gap(5))
					}
					return s.Of(s.Height(bh), s.Padding(0, 18), s.Gap(8))
				}),
			).Children(func() {
				ui.Dynamic(func() {
					sz := float32(27)
					if compactHeader() {
						sz = 20
					}
					renderTrophyIcon(a.assets, sz)
				})
				ui.Show(func() bool { return !landscapeShort() }, func() {
					ui.Text("最佳").Style(
						s.FontWeight(s.Bold),
						s.TextColor(s.Hex("#202d41")),
						s.FontSize(func() float32 {
							if compactHeader() {
								return 13
							}
							return 16
						}),
					)
				})
				ui.Text(func() string {
					b := a.bestRecord.Get()
					if !math.IsInf(b, 0) && !math.IsNaN(b) {
						return Millimeters(b)
					}
					return "—"
				}).Key("best-value").Style(
					s.FontWeight(s.Black),
					s.TextColor(s.Hex("#202d41")),
					s.FontFeatures("tnum"),
					s.FontSize(func() float32 {
						if compactHeader() {
							return 16
						}
						return 22
					}),
				)
				ui.Text("mm").Style(
					s.FontWeight(s.Bold),
					s.TextColor(s.Hex("#202d41")),
					s.Margin(0, 0, 0, -2),
					s.FontSize(func() float32 {
						if compactHeader() {
							return 11
						}
						return 14
					}),
				)
			})

			// Right navigation buttons.
			ui.Row().PassThrough(true).Style(
				s.Align(s.Center),
				s.Gap(func() float32 {
					if compactHeader() {
						return 7
					}
					return 12
				}),
			).Children(func() {
				ui.Show(func() bool {
					p := a.phase.Get()
					return p == phaseReady || p == phaseResult
				}, func() {
					ui.ButtonBase().Key("garage-button").Label("车库").Style(
						pillBtnStyle,
						s.Gap(6),
						s.Dynamic(func() s.Attr {
							bh := buttonHeight()
							if compactHeader() {
								return s.Of(s.Height(bh), s.Padding(0, 12))
							}
							return s.Of(s.Height(bh), s.Padding(0, 17))
						}),
					).OnClick(a.openGarage).Children(func() {
						ui.Show(showCarIcon, func() {
							ui.Dynamic(func() {
								sz := float32(23)
								if compactHeader() {
									sz = 19
								}
								renderCarIcon(a.assets, sz, s.Hex("#202d41"))
							})
						})
						ui.Text("车库").Style(
							s.FontWeight(s.Bold),
							s.TextColor(s.Hex("#202d41")),
							s.FontSize(func() float32 {
								if compactHeader() {
									return 14
								}
								return 16
							}),
						)
					})
				})

				ui.ButtonBase().Key("sound-button").Label("音效").Checked(a.soundEnabled).Style(
					pillBtnStyle,
					s.Dynamic(func() s.Attr {
						bh := buttonHeight()
						return s.Of(s.Width(bh), s.Height(bh))
					}),
				).OnClick(func() {
					a.toggleSound()
					a.focusStage()
				}).Children(func() {
					ui.Dynamic(func() {
						sz := float32(24)
						if compactHeader() {
							sz = 20
						}
						renderSoundIcon(a.assets, a.soundEnabled, sz, s.Hex("#202d41"))
					})
				})

				ui.ButtonBase().Key("help-button").Label("玩法说明").Style(
					pillBtnStyle,
					s.Dynamic(func() s.Attr {
						bh := buttonHeight()
						return s.Of(s.Width(bh), s.Height(bh))
					}),
				).OnClick(a.openHelp).Children(func() {
					ui.Dynamic(func() {
						sz := float32(24)
						if compactHeader() {
							sz = 20
						}
						renderHelpIcon(a.assets, sz, s.Hex("#202d41"))
					})
				})
			})
		})

		// Center Logo (hidden while result banner is shown).
		ui.Show(func() bool { return !showingResult() }, func() {
			ui.Box().IgnoreInput(true).Style(
				s.Position(s.Absolute),
				s.Left(0), s.Right(0),
				s.Align(s.Center),
				s.Top(func() s.Length { return s.Px(logoTop()) }),
			).Children(func() {
				ui.Box().IgnoreInput(true).Label("Just Over").Style(
					s.Dynamic(func() s.Attr {
						lw := logoWidth()
						return s.Of(s.Width(lw), s.Height(lw*(104.0/440.0)))
					}),
				).Draw(func(p *ui.Painter, r ui.Rect) {
					drawPropWithShadow(p, a.assets.Logo, r, 0, 0, 4)
				})
			})
		})

		// Floating wheel-lock wind counter next to car.
		ui.Show(func() bool { return aiming() && a.locks.Get() > 0 }, func() {
			badgeColor := func() s.Color {
				surf := a.setup.Get().Surface
				if a.returning.Get() {
					switch surf {
					case SurfaceFelt:
						return s.Hex("#fff187")
					case SurfaceIce:
						return s.Hex("#064736")
					default:
						return s.Hex("#075e48")
					}
				}
				if surf == SurfaceFelt {
					return s.Hex("#fff9e9")
				}
				return s.Hex("#25354c")
			}

			ui.Row().Key("wind-badge").IgnoreInput(true).Style(
				s.Position(s.Absolute),
				s.Align(s.Center),
				s.Gap(3),
				s.Dynamic(func() s.Attr {
					pos := a.windPos.Get()
					return s.Of(s.Left(pos.X-28), s.Top(pos.Y-14))
				}),
			).Children(func() {
				renderLockIcon(a.assets, 18, badgeColor)
				ui.Text(func() string {
					return fmt.Sprintf("×%d", a.locks.Get())
				}).Style(
					s.FontWeight(800),
					s.FontFeatures("tnum"),
					s.TextColor(badgeColor),
					s.FontSize(func() float32 {
						return max(14, min(20, winSize.Get().Height*0.022))
					}),
					s.Dynamic(func() s.Attr {
						if a.setup.Get().Surface == SurfaceFelt {
							return ui.TextShadow(0, 1, 2, s.Hex("#001f1c"))
						}
						return s.Attr{}
					}),
				)
			})
		})

		// Ready pull-back hint.
		ui.Show(func() bool { return a.phase.Get() == phaseReady }, func() {
			hintColor := func() s.Color {
				if a.setup.Get().Surface == SurfaceFelt {
					return s.Hex("#fff9e9")
				}
				return s.Hex("#202d41")
			}

			ui.Column().Key("ready-hint").IgnoreInput(true).Style(
				s.Position(s.Absolute),
				s.Left(0), s.Right(0),
				s.Align(s.Center),
				s.Top(func() s.Length { return s.Px(winSize.Get().Height * 0.76) }),
			).Children(func() {
				var arrowBox ui.Element
				arrowBox = ui.Box().IgnoreInput(true).Ref(&arrowBox).Style(
					s.Margin(0, 0, 8, 0),
					s.Dynamic(func() s.Attr {
						sz := winSize.Get()
						l := ComputeLayout(float64(sz.Width), float64(sz.Height))
						ah := max(float32(26), min(float32(48), sz.Height*0.055))
						aw := ah * 30.0 / 52.0
						return s.Of(
							s.Width(aw),
							s.Height(ah),
							s.X(float32(a.startX.Get()*l.Scale)),
						)
					}),
				).Draw(func(p *ui.Painter, r ui.Rect) {
					sc := r.H / 52.0
					col := s.Hex("#202d41")
					if a.setup.Peek().Surface == SurfaceFelt {
						col = s.Hex("#fff9e9")
					}
					p.Transform(ui.Scaling(sc, sc).Then(ui.Translation(r.X, r.Y)), func() {
						p.StrokePath(a.assets.HintArrow, 3.6, col)
					})
				})
				ui.Effect(func() {
					a.setup.Get()
					arrowBox.Repaint()
				})

				ui.Text("下拉蓄力，上推锁轮\n松手发车").Style(
					s.FontWeight(s.Bold),
					s.TextAlign(s.Center),
					s.TextColor(hintColor),
					s.LineHeight(1.5),
					s.Dynamic(func() s.Attr {
						sz := winSize.Get()
						var fs, ls float32
						if portraitPhone() {
							fs = min(sz.Width*0.04, 16)
							ls = 0
						} else {
							fs = max(14, min(22, sz.Height*0.023))
							ls = 1
						}
						st := s.Of(s.FontSize(fs), s.LetterSpacing(ls))
						if a.setup.Get().Surface == SurfaceFelt {
							st = s.Of(st, ui.TextShadow(0, 1, 2, s.Hex("#001f1c")))
						}
						return st
					}),
				)
			})
		})

		// Live / final score banner.
		ui.Show(showingResult, func() {
			ui.Box().IgnoreInput(true).Style(
				s.Position(s.Absolute),
				s.Left(0), s.Right(0),
				s.Align(s.Center),
				s.Top(func() s.Length { return s.Px(scoreTop()) }),
			).Children(func() {
				ui.Row().Key("score-banner").Style(
					s.Align(s.Baseline),
					s.Gap(6),
					s.Background(s.Hex("#fff9e9")),
					s.Radius(16),
					s.Shadow(s.BoxShadow{Y: 3, Blur: 8, Color: s.Hex("#2d1b0f30")}),
					s.Dynamic(func() s.Attr {
						if compactHeader() {
							return s.Padding(3, 14, 5, 14)
						}
						return s.Padding(5, 20, 7, 20)
					}),
				).Children(func() {
					ui.Text(func() string { return a.scoreDisp.Get().statusText }).Key("score-status").Style(
						s.FontWeight(800),
						s.TextColor(func() s.Color { return a.scoreDisp.Get().color }),
						s.FontSize(func() float32 {
							sz := winSize.Get()
							if portraitPhone() {
								return min(sz.Width*0.058, sz.Height*0.028)
							}
							return max(18, min(32, sz.Height*0.033))
						}),
					)
					ui.Show(func() bool { return a.scoreDisp.Get().showUnit }, func() {
						ui.Text(func() string { return a.scoreDisp.Get().distanceText }).Key("score-distance").Style(
							s.FontWeight(s.Black),
							s.FontFeatures("tnum"),
							s.TextColor(func() s.Color { return a.scoreDisp.Get().color }),
							s.FontSize(func() float32 {
								sz := winSize.Get()
								if portraitPhone() {
									return min(sz.Width*0.09, sz.Height*0.044)
								}
								return max(24, min(46, sz.Height*0.05))
							}),
						)
						ui.Text("mm").Style(
							s.FontWeight(800),
							s.TextColor(func() s.Color { return a.scoreDisp.Get().color }),
							s.FontSize(func() float32 {
								sz := winSize.Get()
								if portraitPhone() {
									return min(sz.Width*0.052, sz.Height*0.026)
								}
								return max(16, min(30, sz.Height*0.031))
							}),
						)
					})
				})
			})
		})

		// Retry button after car stops.
		ui.Show(func() bool { return a.phase.Get() == phaseResult }, func() {
			ui.Box().PassThrough(true).Style(
				s.Position(s.Absolute),
				s.Left(0), s.Right(0),
				s.Align(s.Center),
				s.Top(func() s.Length { return s.Px(retryTop()) }),
			).Children(func() {
				ui.ButtonBase().Key("retry-button").Label("再来一次").Style(
					navyPillButton,
					s.Dynamic(func() s.Attr {
						sz := winSize.Get()
						bh := max(float32(44), min(float32(58), sz.Height*0.062))
						px := float32(40)
						if landscapeShort() {
							px = 28
						}
						return s.Of(s.Height(bh), s.Padding(0, px))
					}),
				).OnClick(func() {
					mygo.Haptics.Light()
					a.reset(true)
				}).Children(func() {
					ui.Text("再来一次").Style(
						s.FontWeight(s.Bold),
						s.TextColor(s.RGB(255, 255, 255)),
						s.FontSize(func() float32 {
							if landscapeShort() {
								return 16
							}
							return 18
						}),
					)
				})
			})
		})

		// Cancel an active charge on Android back gesture/button without trapping exit while idle.
		ui.Show(aiming, func() {
			ui.Shortcut(0, ui.KeyBack, a.cancel)
		})

		// Modals.
		renderGarageDialog(a)
		renderHelpDialog(a)
	})

	c.After(0, func() {
		a.focusStage()
	})
}

func (a *JustOverApp) setupMenu() {
	if a.isMobile {
		return
	}
	menu := mygo.NewMenu([]*mygo.MenuItem{
		{Role: mygo.RoleAppMenu},
		{
			Label: "游戏",
			Submenu: []*mygo.MenuItem{
				{
					Label:       "重新开始",
					Accelerator: "CmdOrCtrl+N",
					Click: func(*mygo.MenuItem, *mygo.Window) {
						a.reset(a.phase.Peek() == phaseResult)
					},
				},
				{
					Label:       "打开车库…",
					Accelerator: "CmdOrCtrl+,",
					Click: func(*mygo.MenuItem, *mygo.Window) {
						a.openGarage()
					},
				},
				mygo.Separator(),
				{
					ID:          "sound",
					Label:       "音效",
					Type:        mygo.MenuItemCheckbox,
					Checked:     a.soundEnabled.Peek(),
					Accelerator: "CmdOrCtrl+Shift+M",
					Click: func(item *mygo.MenuItem, _ *mygo.Window) {
						// Checkbox items toggle Checked before Click runs.
						next := item.Checked
						a.soundEnabled.Set(next)
						a.sound.SetEnabled(next)
						SaveSoundEnabled(next)
					},
				},
				{
					Label:       "玩法说明",
					Accelerator: "CmdOrCtrl+/",
					Click: func(*mygo.MenuItem, *mygo.Window) {
						a.openHelp()
					},
				},
			},
		},
		{Role: mygo.RoleEditMenu},
		{Role: mygo.RoleWindowMenu},
	})
	a.soundMenuItem = menu.ItemByID("sound")
	mygo.App.SetMenu(menu)
}

func main() {
	mygo.Theme.SetSource(mygo.ThemeLight)
	mygo.SystemBars.SetStyle(mygo.BarStyleDark)

	assets, err := LoadAssets()
	if err != nil {
		log.Fatalf("load assets: %v", err)
	}
	game := newJustOverApp(assets)
	game.setupMenu()

	mygo.App.WhenReady(func() {
		mygo.NewWindow(mygo.WindowOptions{
			Title:          "Just Over · 再走一点",
			Width:          1080,
			Height:         780,
			MinWidth:       520,
			MinHeight:      540,
			TitleBarStyle:  mygo.TitleBarHidden,
			TitleBarHeight: 38,
			Content:        ui.View(game.view),
		})
	})

	if err := mygo.App.Run(); err != nil {
		log.Fatal(err)
	}
}
