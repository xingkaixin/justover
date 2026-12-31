package main

import (
	"math"
	"math/rand/v2"
	"strconv"
)

type Surface string

const (
	SurfaceWood Surface = "wood"
	SurfaceIce  Surface = "ice"
	SurfaceFelt Surface = "felt"
)

type SurfaceSpec struct {
	Key        Surface
	Name       string
	Feel       string
	Resistance float64
	Drift      float64
}

var SurfaceSpecs = []SurfaceSpec{
	{Key: SurfaceWood, Name: "木桌", Feel: "阻力适中", Resistance: 1, Drift: 1},
	{Key: SurfaceIce, Name: "冰面", Feel: "滑行更久", Resistance: 0.66, Drift: 2.4},
	{Key: SurfaceFelt, Name: "毛毡", Feel: "减速更快", Resistance: 1.65, Drift: 0.7},
}

func surfaceSpec(s Surface) SurfaceSpec {
	for _, spec := range SurfaceSpecs {
		if spec.Key == s {
			return spec
		}
	}
	return SurfaceSpecs[0]
}

type Model string

const (
	ModelCoupe Model = "coupe"
	ModelTruck Model = "truck"
	ModelRacer Model = "racer"
)

type ModelSpec struct {
	Key         Model
	Name        string
	Feel        string
	Power       float64
	Sensitivity float64
	Spool       float64
	Coast       float64
	Drift       float64
}

var ModelSpecs = []ModelSpec{
	{Key: ModelCoupe, Name: "跑车", Feel: "均衡", Power: 1, Sensitivity: 1, Spool: 1, Coast: 1, Drift: 1},
	{Key: ModelTruck, Name: "越野车", Feel: "抓地稳", Power: 0.92, Sensitivity: 0.4, Spool: 1.28, Coast: 0.91, Drift: 0.48},
	{Key: ModelRacer, Name: "方程式", Feel: "起步快", Power: 1.16, Sensitivity: 1.2, Spool: 0.68, Coast: 0.9, Drift: 1.3},
}

func modelSpec(m Model) ModelSpec {
	for _, spec := range ModelSpecs {
		if spec.Key == m {
			return spec
		}
	}
	return ModelSpecs[0]
}

type Tuning struct {
	Range float64
	Spool float64
	Coast float64
	Drift float64
}

func ComputeTuning(surface Surface, model Model) Tuning {
	road := surfaceSpec(surface)
	car := modelSpec(model)
	drag := 1 + (road.Resistance-1)*car.Sensitivity
	return Tuning{
		Range: car.Power / drag,
		Spool: car.Spool,
		Coast: car.Coast / drag,
		Drift: car.Drift * road.Drift,
	}
}

const (
	frontAxle    = 305.0
	halfTrack    = 103.0
	EdgeDistance = frontAxle + 120.0
	MaxPull      = 430.0
	LaneWidth    = 840.0
	CarLength    = 390.0
)

type Failure string

const (
	FailureNone Failure = ""
	FailureSide Failure = "side"
	FailureDrop Failure = "drop"
)

type Pose struct {
	X     float64
	Y     float64
	Angle float64
}

type Start struct {
	Pose
	Target float64
}

func variation(limit float64) float64 {
	return (rand.Float64()*2 - 1) * limit
}

func NewStart() Start {
	return Start{
		Pose: Pose{
			X:     variation(105),
			Y:     variation(60),
			Angle: variation(0.085),
		},
		Target: 2100 + variation(540),
	}
}

func replaceCar(start Start) Start {
	start.X += variation(15)
	start.Y += variation(12)
	start.Angle += variation(0.015)
	return start
}

func windSpring(pull float64) float64 {
	return 1000 * (pull / MaxPull) * (1 + variation(0.006))
}

type WindingState struct {
	Origin    Start
	Stored    float64
	Locks     int
	Returning bool
	Active    float64
}

type Winder struct {
	origin    Start
	stored    float64
	locks     int
	base      float64
	peak      float64
	returning bool
}

func NewWinder(start Start) *Winder {
	return &Winder{origin: start}
}

func (w *Winder) Update(pull float64) WindingState {
	// Ignore ~10 screen pixels of pointer jitter before reversing direction.
	const reversal = 32.0
	if w.returning {
		w.base = min(w.base, pull)
		if pull-w.base >= reversal || w.base == 0 {
			w.returning = false
			w.peak = w.base
		}
	}
	if !w.returning {
		w.peak = max(w.peak, pull)
		if w.peak-pull >= reversal {
			w.stored += windSpring(w.peak - w.base)
			w.locks++
			w.origin = replaceCar(w.origin)
			w.returning = true
			w.base = pull
		}
	}
	active := 0.0
	if !w.returning {
		active = max(0, pull-w.base)
	}
	return WindingState{
		Origin:    w.origin,
		Stored:    w.stored,
		Locks:     w.locks,
		Returning: w.returning,
		Active:    active,
	}
}

func WindUp(start Pose, pull, steer float64) Pose {
	angle := max(-0.3, min(0.3, start.Angle+steer))
	return Pose{
		X:     start.X - pull*math.Sin(angle),
		Y:     start.Y - pull*math.Cos(angle),
		Angle: angle,
	}
}

func DistancePastLine(car Pose, target float64) float64 {
	// Rounded bumper corners sit 4 mm ahead of the middle of the tail.
	corner := 63*math.Abs(math.Sin(car.Angle)) - 4*math.Cos(car.Angle)
	return car.Y - max(0, corner) - target
}

func failureAt(car Pose, target float64) Failure {
	side := math.Sin(car.Angle)
	front := car.X + frontAxle*side
	back := car.X + 85*side
	forward := math.Cos(car.Angle)
	if max(math.Abs(front), math.Abs(back))+halfTrack*forward > LaneWidth/2 {
		return FailureSide
	}
	leadingWheel := car.Y + frontAxle*forward + halfTrack*math.Abs(side)
	if leadingWheel > target+EdgeDistance {
		return FailureDrop
	}
	return FailureNone
}

type MotionFrame struct {
	Car     Pose
	Speed   float64
	Failure Failure
	Done    bool
}

func Launch(release Pose, pull float64, winding WindingState, target float64, tune Tuning) func(elapsedMs float64) MotionFrame {
	friction := 1 + variation(0.004)
	energy := winding.Stored + windSpring(winding.Active)
	travel := (pull + energy*tune.Range) / friction
	curvature := variation(0.000024 * tune.Drift)

	at := func(s float64) Pose {
		turn := curvature * s
		angle := release.Angle + turn
		chord := s
		if turn != 0 {
			chord = (2 * math.Sin(turn/2)) / curvature
		}
		return Pose{
			X:     release.X + chord*math.Sin(release.Angle+turn/2),
			Y:     release.Y + chord*math.Cos(release.Angle+turn/2),
			Angle: angle,
		}
	}

	// Step in millimetres so a skipped frame cannot miss a sideline crossing.
	exitDist := math.Inf(1)
	fail := FailureNone
	steps := int(math.Ceil(travel))
	for mm := 1; mm <= steps; mm++ {
		dist := min(float64(mm), travel)
		fail = failureAt(at(dist), target)
		if fail != FailureNone {
			exitDist = dist
			break
		}
	}

	load := math.Sqrt((pull + energy) / (2300 * friction))
	powered := 340 * load * tune.Spool
	duration := powered + 3060*load*tune.Coast
	drive := powered / duration
	peak := 1 / (drive/2 + (1-drive)/3)

	return func(elapsedMs float64) MotionFrame {
		t := min(elapsedMs/duration, 1)
		coast := (1 - t) / (1 - drive)
		var fraction, velocity float64
		if t < drive {
			fraction = (peak * t * t) / (2 * drive)
			velocity = t / drive
		} else {
			fraction = 1 - (peak*(1-drive)*coast*coast*coast)/3
			velocity = coast * coast
		}
		dist := travel * fraction
		if fail == FailureDrop && dist >= exitDist {
			return MotionFrame{Car: at(exitDist), Speed: 0, Failure: fail, Done: true}
		}
		// Brake over the next 120 mm to leave the offending wheel visibly outside the lane.
		braking := max(0, min(1, (dist-exitDist)/240))
		done := t == 1 || braking == 1
		speed := 0.0
		if !done {
			speed = (velocity * peak * travel * (1 - braking)) / (duration * 2.15)
		}
		activeFail := FailureNone
		if dist >= exitDist {
			activeFail = fail
		}
		return MotionFrame{
			Car:     at(min(dist, exitDist) + 120*braking*(2-braking)),
			Speed:   speed,
			Failure: activeFail,
			Done:    done,
		}
	}
}

func Millimeters(distance float64) string {
	rounded := math.Round(math.Abs(distance))
	if rounded == 0 && distance != 0 {
		return "<1"
	}
	return strconv.Itoa(int(rounded))
}

type TrackLayout struct {
	Width  float64
	Height float64
	Scale  float64
	Start  float64
	Lane   float64
}

type CameraFrame struct {
	StartY      float64
	Travel      float64
	Progress    float64
	Factor      float64
	Scroll      float64
	Ground      float64
	Goal        float64
	FinishEdgeY float64
}

func ComputeLayout(width, height float64) TrackLayout {
	safeW := max(1, width)
	safeH := max(1, height)
	scale := min(safeH*0.000435, (safeW*0.64)/LaneWidth)
	start := safeH * 0.695
	return TrackLayout{
		Width:  safeW,
		Height: safeH,
		Scale:  scale,
		Start:  start,
		Lane:   LaneWidth * scale,
	}
}

func ComputeCamera(pose Pose, origin Start, layout TrackLayout, reducedMotion bool) CameraFrame {
	startY := layout.Start - origin.Y*layout.Scale
	travel := max(0, pose.Y-origin.Y)
	progress := min(1, travel/(origin.Target-origin.Y))
	factor := 1.0
	if !reducedMotion {
		factor = 1 + 0.22*progress
	}
	past := max(0, pose.Y-origin.Target)
	tail := startY - layout.Height*0.14*progress - min(layout.Height*0.16, past*layout.Scale*factor)
	scroll := tail - startY + travel*layout.Scale*factor
	ground := startY + scroll
	goal := (origin.Y - origin.Target) * layout.Scale
	finishEdgeY := startY + goal - EdgeDistance*layout.Scale
	return CameraFrame{
		StartY:      startY,
		Travel:      travel,
		Progress:    progress,
		Factor:      factor,
		Scroll:      scroll,
		Ground:      ground,
		Goal:        goal,
		FinishEdgeY: finishEdgeY,
	}
}
