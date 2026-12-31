package main

import (
	"math"
	"math/rand/v2"
	"strings"

	"github.com/egoist/mygo/plugins/preferences"
)

type Paint string

type PaintSpec struct {
	Name Paint
	Hue  float64
}

var PaintSpecs = []PaintSpec{
	{Name: "朱红", Hue: 4},
	{Name: "金黄", Hue: 44},
	{Name: "翡翠", Hue: 154},
	{Name: "海蓝", Hue: 213},
	{Name: "紫罗兰", Hue: 268},
	{Name: "桃粉", Hue: 333},
}

func paintHue(p Paint) float64 {
	for _, spec := range PaintSpecs {
		if spec.Name == p {
			return spec.Hue
		}
	}
	return PaintSpecs[0].Hue
}

func validPaint(p Paint) bool {
	for _, spec := range PaintSpecs {
		if spec.Name == p {
			return true
		}
	}
	return false
}

func validSurface(s Surface) bool {
	for _, spec := range SurfaceSpecs {
		if spec.Key == s {
			return true
		}
	}
	return false
}

func validModel(m Model) bool {
	for _, spec := range ModelSpecs {
		if spec.Key == m {
			return true
		}
	}
	return false
}

type GarageSetup struct {
	Surface Surface `json:"surface"`
	Shuffle bool    `json:"shuffle"`
	Model   Model   `json:"model"`
	Paint   Paint   `json:"paint"`
	Number  string  `json:"number"`
}

var DefaultGarage = GarageSetup{
	Surface: SurfaceWood,
	Shuffle: false,
	Model:   ModelCoupe,
	Paint:   "朱红",
	Number:  "7",
}

func SanitizeCarNumber(s string) string {
	var b strings.Builder
	for _, r := range s {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
			if b.Len() == 2 {
				break
			}
		}
	}
	return b.String()
}

func sanitizeGarage(g GarageSetup) GarageSetup {
	if !validSurface(g.Surface) {
		g.Surface = DefaultGarage.Surface
	}
	if !validModel(g.Model) {
		g.Model = DefaultGarage.Model
	}
	if !validPaint(g.Paint) {
		g.Paint = DefaultGarage.Paint
	}
	g.Number = SanitizeCarNumber(g.Number)
	if g.Number == "" {
		g.Number = DefaultGarage.Number
	}
	return g
}

func RecordKeyFor(surface Surface, model Model) string {
	if surface == SurfaceWood && model == ModelCoupe {
		return "edgeBest"
	}
	return "edgeBest-" + string(surface) + "-" + string(model)
}

func PickNextSurface(current Surface) Surface {
	others := make([]Surface, 0, len(SurfaceSpecs)-1)
	for _, spec := range SurfaceSpecs {
		if spec.Key != current {
			others = append(others, spec.Key)
		}
	}
	if len(others) == 0 {
		return current
	}
	return others[rand.IntN(len(others))]
}

func LoadGarageSetup() GarageSetup {
	var saved GarageSetup
	if !preferences.Get("garage", &saved) {
		return DefaultGarage
	}
	return sanitizeGarage(saved)
}

func SaveGarageSetup(setup GarageSetup) {
	_ = preferences.Set("garage", sanitizeGarage(setup))
}

func LoadBestRecord(key string) float64 {
	var val float64
	if !preferences.Get(key, &val) || math.IsNaN(val) || math.IsInf(val, 0) || val <= 0 {
		return math.Inf(1)
	}
	return val
}

func SaveBestRecord(key string, value float64) {
	if !math.IsNaN(value) && !math.IsInf(value, 0) && value > 0 {
		_ = preferences.Set(key, value)
	}
}

func LoadSoundEnabled() bool {
	var state string
	if preferences.Get("sound", &state) && state == "off" {
		return false
	}
	return true
}

func SaveSoundEnabled(enabled bool) {
	state := "on"
	if !enabled {
		state = "off"
	}
	_ = preferences.Set("sound", state)
}
