package main

import (
	"math"
	"sync/atomic"

	"github.com/egoist/mygo/audio"
)

const audioSampleRate = 44100

type toneSpec struct {
	hz       float64
	duration float64
	delay    float64
	gain     float64
}

func synthTriangle(tones []toneSpec) *audio.Sound {
	totalSec := 0.0
	for _, t := range tones {
		if end := t.delay + t.duration; end > totalSec {
			totalSec = end
		}
	}
	totalSamples := max(1, int(math.Ceil(totalSec*audioSampleRate)))
	buf := make([]float32, totalSamples)

	for _, tone := range tones {
		startSample := int(math.Floor(tone.delay * audioSampleRate))
		length := max(1, int(math.Floor(tone.duration*audioSampleRate)))
		gain := tone.gain
		if gain == 0 {
			gain = 0.22
		}
		// Match Web Audio exponentialRampToValueAtTime(0.0001) decay curve.
		decayRate := math.Log(0.0001/0.13) / float64(length)
		fadeIn := min(48, int(float64(length)*0.15))

		for i := 0; i < length && startSample+i < totalSamples; i++ {
			phase := math.Mod(float64(i)*tone.hz/audioSampleRate, 1)
			tri := 4*math.Abs(phase-0.5) - 1
			attack := 1.0
			if fadeIn > 0 && i < fadeIn {
				attack = float64(i) / float64(fadeIn)
			}
			env := gain * attack * math.Exp(decayRate*float64(i))
			buf[startSample+i] += float32(tri * env)
		}
	}
	return audio.NewSound(audioSampleRate, 1, buf)
}

type rollOsc struct {
	targetBits atomic.Uint64
	phase      float64
	freq       float64
	gain       float64
	smooth     float64
}

func (r *rollOsc) SampleRate() int         { return audioSampleRate }
func (r *rollOsc) Channels() int           { return 1 }
func (r *rollOsc) Len() int64              { return -1 }
func (r *rollOsc) SetPosition(int64) error { return nil }

func (r *rollOsc) setSpeed(speed float64) {
	r.targetBits.Store(math.Float64bits(speed))
}

func (r *rollOsc) Read(buf []float32) (int, error) {
	targetSpeed := math.Float64frombits(r.targetBits.Load())
	targetFreq := 32 + targetSpeed*110
	targetGain := 0.032 * targetSpeed
	if r.freq == 0 {
		r.freq = targetFreq
	}
	// 25 ms exponential smoothing matches Web Audio setTargetAtTime.
	alpha := 1 - math.Exp(-1.0/(0.025*audioSampleRate))
	for i := range buf {
		r.freq += (targetFreq - r.freq) * alpha
		r.gain += (targetGain - r.gain) * alpha
		r.phase += r.freq / audioSampleRate
		if r.phase >= 1 {
			r.phase -= math.Floor(r.phase)
		}
		saw := 2*r.phase - 1
		r.smooth = r.smooth*0.65 + saw*0.35
		buf[i] = float32(r.smooth * r.gain)
	}
	return len(buf), nil
}

type SoundBank struct {
	enabled bool

	tick    *audio.Sound
	maxPull *audio.Sound
	lock    *audio.Sound
	launch  *audio.Sound
	win     *audio.Sound
	lose    *audio.Sound
	toggle  *audio.Sound

	rollOsc     *rollOsc
	rollPlayer  *audio.Player
	rollPlaying bool
}

func NewSoundBank(enabled bool) *SoundBank {
	osc := &rollOsc{}
	return &SoundBank{
		enabled: enabled,
		tick:    synthTriangle([]toneSpec{{hz: 920, duration: 0.035}}),
		maxPull: synthTriangle([]toneSpec{{hz: 520, duration: 0.12}}),
		lock: synthTriangle([]toneSpec{
			{hz: 1050, duration: 0.035, delay: 0},
			{hz: 560, duration: 0.09, delay: 0.035},
		}),
		launch: synthTriangle([]toneSpec{{hz: 340, duration: 0.08}}),
		win: synthTriangle([]toneSpec{
			{hz: 660, duration: 0.22, delay: 0},
			{hz: 988, duration: 0.35, delay: 0.105},
		}),
		lose: synthTriangle([]toneSpec{
			{hz: 294, duration: 0.22, delay: 0},
			{hz: 220, duration: 0.35, delay: 0.105},
		}),
		toggle:     synthTriangle([]toneSpec{{hz: 740, duration: 0.15}}),
		rollOsc:    osc,
		rollPlayer: audio.NewPlayer(osc),
	}
}

func (s *SoundBank) SetEnabled(enabled bool) {
	s.enabled = enabled
	if !enabled {
		s.UpdateRoll(0)
	} else {
		s.toggle.Play()
	}
}

func (s *SoundBank) PlayTick() {
	if s.enabled {
		s.tick.Play()
	}
}

func (s *SoundBank) PlayMaxPull() {
	if s.enabled {
		s.maxPull.Play()
	}
}

func (s *SoundBank) PlayLock() {
	if s.enabled {
		s.lock.Play()
	}
}

func (s *SoundBank) PlayLaunch() {
	if s.enabled {
		s.launch.Play()
	}
}

func (s *SoundBank) PlayFinish(crossed bool) {
	if !s.enabled {
		return
	}
	if crossed {
		s.win.Play()
	} else {
		s.lose.Play()
	}
}

func (s *SoundBank) UpdateRoll(speed float64) {
	if !s.enabled || speed <= 0.002 {
		s.rollOsc.setSpeed(0)
		if s.rollPlaying {
			s.rollPlayer.Pause()
			s.rollPlaying = false
		}
		return
	}
	s.rollOsc.setSpeed(speed)
	if !s.rollPlaying {
		s.rollPlaying = true
		s.rollPlayer.Play()
	}
}

func (s *SoundBank) Close() {
	s.UpdateRoll(0)
	if s.rollPlayer != nil {
		s.rollPlayer.Close()
	}
}
