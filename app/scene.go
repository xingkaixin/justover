package main

import (
	"fmt"
	"math"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

type SceneState struct {
	Surface       Surface
	Sprite        *CarSprite
	Layout        TrackLayout
	Camera        CameraFrame
	Pose          Pose
	Origin        Start
	Aiming        bool
	Launched      bool
	Failure       Failure
	Fall          float64
	Lift          float64
	HideMemo      bool
	ReducedMotion bool
}

var (
	// Pre-scaled 20x (52x136) so GPU path rasterization is supersampled instead of upscaled.
	paperClipPath = ui.MustParsePath("M11.6 114L11.6 25A14.4 14.4 0 0 1 40.4 25L40.4 113A11.2 11.2 0 0 1 18 113L18 33A7.4 7.4 0 0 1 32.8 33L32.8 99")

	woodVignette = ui.RadialGradient{
		Center: ui.Point{X: 0.42, Y: 0.54},
		Stops: []ui.GradientStop{
			{Color: s.Hex("#fff2d960"), At: 0},
			{Color: s.Hex("#ffdfa82b"), At: 0.50},
			{Color: s.Hex("#79370621"), At: 1},
		},
	}
	iceVignette = ui.RadialGradient{
		Center: ui.Point{X: 0.47, Y: 0.76},
		Stops: []ui.GradientStop{
			{Color: s.Hex("#effeff4d"), At: 0},
			{Color: s.Hex("#3477a526"), At: 0.62},
			{Color: s.Hex("#246ba052"), At: 1},
		},
	}
	feltVignette = ui.RadialGradient{
		Center: ui.Point{X: 0.48, Y: 0.78},
		Stops: []ui.GradientStop{
			{Color: s.Hex("#57e5b224"), At: 0},
			{Color: s.Transparent, At: 0.45},
			{Color: s.Hex("#00281a66"), At: 1},
		},
	}

	cupHandleGrad = ui.LinearGradient{
		Angle: 165,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#c1ac90"), At: 0},
			{Color: s.Hex("#fffef5"), At: 0.35},
			{Color: s.Hex("#fff9e9"), At: 0.62},
			{Color: s.Hex("#bfb09b"), At: 1},
		},
	}
	cupRimGrad = ui.LinearGradient{
		Angle: 125,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#fffef5"), At: 0.15},
			{Color: s.Hex("#f4eadd"), At: 0.61},
			{Color: s.Hex("#c7b4a0"), At: 0.84},
		},
	}
	coffeeGrad = ui.RadialGradient{
		Center: ui.Point{X: 0.5, Y: 0.5},
		Stops: []ui.GradientStop{
			{Color: s.Hex("#321509"), At: 0.40},
			{Color: s.Hex("#51220a"), At: 0.60},
			{Color: s.Hex("#a96428"), At: 0.64},
			{Color: s.Hex("#4e230c"), At: 0.66},
			{Color: s.Hex("#e5d8c1"), At: 0.67},
		},
	}
	coffeeSpecGrad = ui.LinearGradient{
		Angle: 125,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#ffffff55"), At: 0},
			{Color: s.Transparent, At: 0.58},
		},
	}
	stickyNoteGrad = ui.LinearGradient{
		Angle: 163,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#ffe771"), At: 0},
			{Color: s.Hex("#fff294"), At: 0.80},
			{Color: s.Hex("#ffe265"), At: 1},
		},
	}
	puckGrad = ui.RadialGradient{
		Center: ui.Point{X: 0.25, Y: 0.20},
		Stops: []ui.GradientStop{
			{Color: s.Hex("#49525d"), At: 0},
			{Color: s.Hex("#19222d"), At: 0.78},
		},
	}
	cueBandsGrad = ui.LinearGradient{
		Angle: 180,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#3f799b"), At: 0},
			{Color: s.Hex("#3f799b"), At: 0.018},
			{Color: s.Hex("#fff9db"), At: 0.018},
			{Color: s.Hex("#fff9db"), At: 0.06},
			{Color: s.Hex("#e8bc77"), At: 0.06},
			{Color: s.Hex("#e8bc77"), At: 0.62},
			{Color: s.Hex("#202833"), At: 0.62},
			{Color: s.Hex("#202833"), At: 0.64},
			{Color: s.Hex("#e1bd81"), At: 0.64},
			{Color: s.Hex("#e1bd81"), At: 0.67},
			{Color: s.Hex("#392526"), At: 0.67},
			{Color: s.Hex("#392526"), At: 0.94},
			{Color: s.Hex("#ffd89a"), At: 0.94},
			{Color: s.Hex("#ffd89a"), At: 0.96},
			{Color: s.Hex("#192229"), At: 0.96},
			{Color: s.Hex("#192229"), At: 1},
		},
	}
	cueShadeGrad = ui.LinearGradient{
		Angle: 90,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#21140c45"), At: 0},
			{Color: s.Hex("#ffffff77"), At: 0.35},
			{Color: s.Transparent, At: 0.64},
			{Color: s.Hex("#240f0066"), At: 1},
		},
	}
	ballShadeGrad = ui.RadialGradient{
		Center: ui.Point{X: 0.36, Y: 0.28},
		Stops: []ui.GradientStop{
			{Color: s.Hex("#ffffff55"), At: 0},
			{Color: s.Transparent, At: 0.38},
			{Color: s.Hex("#00000018"), At: 0.54},
			{Color: s.Hex("#00000066"), At: 0.76},
			{Color: s.Hex("#ffffff44"), At: 0.95},
		},
	}
	ballSpecGrad = ui.RadialGradient{
		Center: ui.Point{X: 0.32, Y: 0.19},
		Stops: []ui.GradientStop{
			{Color: s.Hex("#ffffffc2"), At: 0},
			{Color: s.Transparent, At: 0.22},
		},
	}
	ballBadgeGrad = ui.LinearGradient{
		Angle: 145,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#fffef4"), At: 0},
			{Color: s.Hex("#e6e2d9"), At: 1},
		},
	}
	laneWashGrad = ui.LinearGradient{
		Angle: 180,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#fffefa00"), At: 0.08},
			{Color: s.Hex("#fffefa25"), At: 0.35},
			{Color: s.Hex("#fffefa00"), At: 1},
		},
	}
	cliffFloorGrad = ui.LinearGradient{
		Angle: 180,
		Stops: []ui.GradientStop{
			{Color: s.Hex("#384759"), At: 0},
			{Color: s.Hex("#172134"), At: 1},
		},
	}
)

func drawScene(p *ui.Painter, r ui.Rect, assets *AssetBank, st SceneState) {
	p.Clip(r, 0, func() {
		p.Transform(ui.Translation(r.X, r.Y), func() {
			drawDesk(p, assets, st)
			drawTrackAndCar(p, assets, st)
		})
	})
}

func drawDesk(p *ui.Painter, assets *AssetBank, st SceneState) {
	w := float32(st.Layout.Width)
	h := float32(st.Layout.Height)
	f := float32(st.Camera.Factor)
	startY := float32(st.Camera.StartY)
	scroll := float32(st.Camera.Scroll)

	camXf := ui.Scaling(f, f).Around(w/2, startY).Then(ui.Translation(0, scroll))
	p.Transform(camXf, func() {
		areaX := -w * 0.2
		areaY := -h * 1.8
		areaW := w * 1.4
		areaH := h * 3.0
		area := ui.Rect{X: areaX, Y: areaY, W: areaW, H: areaH}

		var baseColor s.Color
		var vignette ui.RadialGradient
		switch st.Surface {
		case SurfaceIce:
			baseColor = s.Hex("#a9d6ec")
			vignette = iceVignette
		case SurfaceFelt:
			baseColor = s.Hex("#0e5e48")
			vignette = feltVignette
		default:
			baseColor = s.Hex("#ecba81")
			vignette = woodVignette
		}
		p.Fill(area, baseColor, 0)

		tex := assets.SurfaceTexture(st.Surface)
		if tex != nil {
			var tileW, tileH float32
			switch st.Surface {
			case SurfaceWood:
				tileW = max(w, h*1.34)
				tileH = tileW * (1800.0 / 2400.0)
			case SurfaceIce:
				tileW, tileH = 880, 880
			case SurfaceFelt:
				tileW, tileH = 720, 720
			}
			cols := int(math.Ceil(float64(areaW/tileW))) + 1
			rows := int(math.Ceil(float64(areaH/tileH))) + 1
			startX := areaX + (areaW-float32(cols)*tileW)/2
			startTileY := areaY + areaH - float32(rows)*tileH
			for row := 0; row < rows; row++ {
				for col := 0; col < cols; col++ {
					tileRect := ui.Rect{
						X: startX + float32(col)*tileW,
						Y: startTileY + float32(row)*tileH,
						W: tileW + 1,
						H: tileH + 1,
					}
					p.Image(tex, tileRect, ui.FillBox)
				}
			}
		}

		p.FillRadialGradient(area, vignette, 0)

		unit := min(w*0.01, h*0.0155)
		wide := w > h
		compactAspect := w/h <= 11.0/10.0
		portraitPhone := w <= 600 && h > w
		finishEdgeY := float32(st.Camera.FinishEdgeY)

		switch st.Surface {
		case SurfaceWood:
			drawWoodProps(p, assets, w, h, unit, wide, compactAspect, portraitPhone, finishEdgeY, st.HideMemo)
		case SurfaceIce:
			drawIceProps(p, assets, w, h, unit, wide, finishEdgeY)
		case SurfaceFelt:
			drawFeltProps(p, assets, w, h, unit, wide, finishEdgeY)
		}
	})
}

func drawPropWithShadow(p *ui.Painter, sp PropSprite, dst ui.Rect, rotDeg, dx, dy float32) {
	cx := dst.X + dst.W/2
	cy := dst.Y + dst.H/2
	p.Transform(ui.Rotation(rotDeg).Around(cx, cy), func() {
		if sp.Shadow != nil && sp.Bitmap != nil {
			bw, bh := sp.Bitmap.Size()
			sw, sh := sp.Shadow.Size()
			if bw > 0 && bh > 0 {
				padX := float32(sw-bw) / (2 * float32(bw)) * dst.W
				padY := float32(sh-bh) / (2 * float32(bh)) * dst.H
				// Shadow offset in CSS drop-shadow is in screen space after rotation,
				// so counter-rotate (dx, dy) into the prop's local frame.
				rad := float64(-rotDeg) * math.Pi / 180
				cos, sin := float32(math.Cos(rad)), float32(math.Sin(rad))
				ldx := dx*cos - dy*sin
				ldy := dx*sin + dy*cos
				p.Image(sp.Shadow, ui.Rect{
					X: dst.X - padX + ldx,
					Y: dst.Y - padY + ldy,
					W: dst.W + padX*2,
					H: dst.H + padY*2,
				}, ui.FillBox)
			}
		}
		if sp.Bitmap != nil {
			p.Image(sp.Bitmap, dst, ui.FillBox)
		}
	})
}

func drawPaperClip(p *ui.Painter, col s.Color, u, x, y, rotDeg float32) {
	w := u * 2.6
	h := u * 6.8
	cx, cy := x+w/2, y+h/2
	p.Transform(ui.Rotation(rotDeg).Around(cx, cy), func() {
		rad := float64(-rotDeg) * math.Pi / 180
		cos, sin := float32(math.Cos(rad)), float32(math.Sin(rad))
		sdx := (u*0.08)*cos - (u*0.16)*sin
		sdy := (u*0.08)*sin + (u*0.16)*cos

		sc := u / 20.0
		p.Transform(ui.Scaling(sc, sc).Then(ui.Translation(x+sdx, y+sdy)), func() {
			p.StrokePath(paperClipPath, 5.2, s.Hex("#53290766"))
		})
		p.Transform(ui.Scaling(sc, sc).Then(ui.Translation(x, y)), func() {
			p.StrokePath(paperClipPath, 5.2, col)
		})
	})
}

func drawCoffeeCup(p *ui.Painter, u, x, y float32) {
	size := u * 17
	pad := u * 0.85

	// Handle behind ceramic rim.
	handleRect := ui.Rect{
		X: x - u*3.1,
		Y: y + size - u*0.02 - u*2.65,
		W: u * 6,
		H: u * 2.65,
	}
	hcx, hcy := handleRect.X+handleRect.W/2, handleRect.Y+handleRect.H/2
	p.Transform(ui.Rotation(-42).Around(hcx, hcy), func() {
		p.Shadow(handleRect, u*2, 0, u*0.5, u*0.6, 0, s.Hex("#4a230958"))
		p.FillGradient(handleRect, cupHandleGrad, u*2)
	})

	cupRect := ui.Rect{X: x, Y: y, W: size, H: size}
	rad := size / 2
	p.Shadow(cupRect, rad, u*0.4, u*0.7, u*0.4, 0, s.Hex("#5023064a"))
	p.Shadow(cupRect, rad, u*0.8, u*1.4, u*1.6, 0, s.Hex("#73360340"))
	p.FillGradient(cupRect, cupRimGrad, rad)
	p.InsetShadow(cupRect, rad, -u*0.15, -u*0.2, u*0.34, 0, s.Hex("#ae9c8b"))
	p.InsetShadow(cupRect, rad, u*0.16, u*0.22, u*0.2, 0, s.RGB(255, 255, 255))

	innerSize := size - pad*2
	innerRect := ui.Rect{X: x + pad, Y: y + pad, W: innerSize, H: innerSize}
	innerRad := innerSize / 2
	p.Clip(innerRect, innerRad, func() {
		p.FillRadialGradient(innerRect, coffeeGrad, innerRad)

		// Crema flecks.
		flecks := [][4]float32{
			{0.27, 0.14, 0.011, 0},
			{0.30, 0.12, 0.007, 0},
			{0.91, 0.62, 0.012, 1},
			{0.92, 0.58, 0.009, 1},
		}
		for _, fl := range flecks {
			r := innerSize * fl[2]
			c := s.Hex("#c98947")
			if fl[3] > 0 {
				c = s.Hex("#e8bf8f")
			}
			p.Fill(ui.Rect{
				X: innerRect.X + innerSize*fl[0] - r,
				Y: innerRect.Y + innerSize*fl[1] - r,
				W: r * 2,
				H: r * 2,
			}, c, r)
		}

		// Specular highlight.
		specRect := ui.Rect{
			X: innerRect.X + innerSize*0.15,
			Y: innerRect.Y + innerSize*0.14,
			W: innerSize * 0.46,
			H: innerSize * 0.36,
		}
		p.Transform(ui.Rotation(-28).Around(specRect.X+specRect.W/2, specRect.Y+specRect.H/2), func() {
			p.FillGradient(specRect, coffeeSpecGrad, min(specRect.W, specRect.H)/2)
		})

		p.InsetShadow(innerRect, innerRad, u*0.2, u*0.52, u*0.6, 0, s.Hex("#38201185"))
	})
}

func drawStickyNote(p *ui.Painter, assets *AssetBank, fontSize, x, y float32, compact bool) {
	w := fontSize * 6.5
	h := fontSize * 6.2
	padTop := fontSize * 1.25
	padLeft := fontSize * 0.95
	if compact {
		w = fontSize * 6.0
		h = fontSize * 5.45
		padTop = fontSize * 1.1
		padLeft = fontSize * 0.62
	}
	noteRect := ui.Rect{X: x, Y: y, W: w, H: h}
	cx, cy := x+w/2, y+h/2
	radii := [4]float32{0, 0, fontSize * 0.6, 0}

	p.Transform(ui.Rotation(9).Around(cx, cy), func() {
		p.ShadowRadii(noteRect, radii, fontSize*0.09, fontSize*0.22, fontSize*0.28, 0, s.Hex("#723a1550"))
		br := fontSize * 0.6
		var notePath ui.Path
		notePath.MoveTo(x, y).
			LineTo(x+w, y).
			LineTo(x+w, y+h-br).
			QuadTo(x+w, y+h, x+w-br, y+h).
			LineTo(x, y+h).
			Close()
		p.FillPathGradient(&notePath, stickyNoteGrad)

		// Translucent masking tape at top.
		tape := ui.Rect{
			X: x + w*0.22,
			Y: y - h*0.07,
			W: w * 0.55,
			H: h * 0.17,
		}
		p.Transform(ui.Rotation(-13).Around(tape.X+tape.W/2, tape.Y+tape.H/2), func() {
			p.Fill(tape, s.Hex("#fffae594"), 2)
		})

		fontAttr := s.Of(s.FontSize(fontSize), s.LineHeight(1.38))
		if assets.NoteFontLoaded {
			fontAttr = s.Of(s.Font("Note"), fontAttr)
		}
		layout := p.ShapeText("车尾过线\n越近越好！", fontAttr, 0)
		p.Text(layout, x+padLeft, y+padTop, s.Hex("#202d41"))

		sqScale := (fontSize * 4) / 120.0
		sqY := y + padTop + layout.Height + fontSize*0.06
		p.Transform(ui.Scaling(sqScale, sqScale).Then(ui.Translation(x+padLeft, sqY)), func() {
			p.StrokePath(assets.MemoSquiggle, 3, s.Hex("#f15b34"))
		})
	})
}

func drawWoodProps(p *ui.Painter, assets *AssetBank, w, h, u float32, wide, ca, portraitPhone bool, finishEdgeY float32, hideMemo bool) {
	var (
		padW, padLeft, padTop          float32
		pencilW, pencilLeft, pencilTop float32
		pencilRot                      float32
		cupUnit, cupTop, cupRight      float32
		memoFont, memoTop, memoRight   float32
		blueU, blueLeft, blueTop       float32
		coralU, coralLeft, coralTop    float32
		greenU, greenRight, greenTop   float32
	)
	if portraitPhone {
		padW = min(u*42, h*0.22)
		padLeft = w*0.12 - padW
		padTop = h * 0.32
		pencilW = min(u*4, h*0.02)
		pencilLeft = u * 6
		pencilTop = h * 0.55
		pencilRot = 14
		cupUnit = min(u*1.68, h*0.01)
		cupTop = h * 0.33
		cupRight = -cupUnit * 10
		memoFont = min(u*4.3, h*0.022)
		memoTop = h * 0.76
		memoRight = -memoFont * 0.4
		blueU, blueLeft, blueTop = u*1.45, w*0.08, h*0.82
		coralU, coralLeft, coralTop = u*1.5, w*0.12, h*0.88
		greenU, greenRight, greenTop = u*1.5, w*0.07, h*0.60
	} else {
		padW = u * 26
		padLeft = -u * 8
		if ca {
			padLeft = -u * 13
		}
		padTop = h * 0.19
		pencilW = u * 2.15
		pencilLeft = u * 21.5
		if ca {
			pencilLeft = u * 12
		}
		pencilTop = h * 0.37
		pencilRot = 24
		cupUnit = u
		cupTop = h * 0.13
		cupRight = -u * 3.4
		if ca {
			cupTop = h * 0.17
			cupRight = -u * 5
		}
		memoFont = u * 2.13
		memoTop = h * 0.54
		memoRight = u * 9.6
		if ca {
			memoTop = h * 0.51
			memoRight = u * 3.2
		}
		blueU, blueLeft, blueTop = u, w*0.11, h*0.77
		coralU, coralLeft, coralTop = u, w*0.16, h*0.83
		greenU = u
		greenRight = w * 0.25
		if ca {
			greenRight = w * 0.12
		}
		greenTop = h * 0.40
	}

	drawPropWithShadow(p, assets.Notebook, ui.Rect{
		X: padLeft, Y: padTop, W: padW, H: padW * (374.0 / 340.0),
	}, -16, u*0.15, u*0.40)

	drawPropWithShadow(p, assets.Pencil, ui.Rect{
		X: pencilLeft, Y: pencilTop, W: pencilW, H: pencilW * (407.0 / 34.0),
	}, pencilRot, u*0.22, u*0.32)

	cupSize := cupUnit * 17
	drawCoffeeCup(p, cupUnit, w-cupRight-cupSize, cupTop)

	if !hideMemo {
		memoW := memoFont * 6.5
		if portraitPhone {
			memoW = memoFont * 6.0
		}
		drawStickyNote(p, assets, memoFont, w-memoRight-memoW, memoTop, portraitPhone)
	}

	drawPaperClip(p, s.Hex("#297bb5"), blueU, blueLeft, blueTop, 57)
	drawPaperClip(p, s.Hex("#ed4d35"), coralU, coralLeft, coralTop, -21)
	drawPaperClip(p, s.Hex("#329c89"), greenU, w-greenRight-greenU*2.6, greenTop, 38)

	if wide {
		fpW := min(u*2.15, h*0.025)
		fpH := fpW * (407.0 / 34.0)
		drawPropWithShadow(p, assets.PencilFinish, ui.Rect{
			X: w - w*0.19 - fpW,
			Y: finishEdgeY + h*0.05,
			W: fpW,
			H: fpH,
		}, -24, u*0.22, u*0.32)
		drawPaperClip(p, s.Hex("#ec4331"), u, w*0.20, finishEdgeY+h*0.13, 35)
		drawPaperClip(p, s.Hex("#ebac00"), u, w*0.16, finishEdgeY+h*0.05, -57)
	}
}

func drawHockeyPuck(p *ui.Painter, u, diamFactor, x, y, rotDeg float32) {
	size := u * diamFactor
	rad := size / 2
	rect := ui.Rect{X: x, Y: y, W: size, H: size}

	p.Transform(ui.Rotation(rotDeg).Around(x+rad, y+rad), func() {
		p.Shadow(rect, rad, u*0.25, u*0.84, u*0.63, 0, s.Hex("#193a5980"))
		p.Shadow(rect, rad, 0, u*0.45, 0, 0, s.Hex("#0c1820"))
		p.FillRadialGradient(rect, puckGrad, rad)
		p.InsetShadow(rect, rad, u*0.12, u*0.16, u*0.2, 0, s.Hex("#ffffff54"))

		ring1 := ui.Rect{X: x + size*0.08, Y: y + size*0.08, W: size * 0.84, H: size * 0.84}
		p.Shadow(ring1, ring1.W/2, 0, u*0.09, 0, 0, s.Hex("#ffffff35"))
		p.Border(ring1, s.Hex("#111f2c"), max(1, u*0.16), ring1.W/2)

		ring2 := ui.Rect{X: x + size*0.17, Y: y + size*0.17, W: size * 0.66, H: size * 0.66}
		p.Border(ring2, s.Hex("#111f2c"), max(0.75, u*0.07), ring2.W/2)
	})
}

func drawIceProps(p *ui.Painter, assets *AssetBank, w, h, u float32, wide bool, finishEdgeY float32) {
	// Faceoff circle.
	fcSize := u * 32
	fcRight := -u * 18
	fcTop := h * 0.31
	if wide {
		fcRight = -u * 10
		fcTop = h * 0.20
	}
	fcX := w - fcRight - fcSize
	fcRect := ui.Rect{X: fcX, Y: fcTop, W: fcSize, H: fcSize}
	redInk := s.Hex("#dc4e4d8f")
	p.Border(fcRect, redInk, max(2, u*0.6), fcSize/2)

	barW := max(2, u*0.55)
	barSpan := u * 17
	barH := u * 8
	barLeft := fcX + (fcSize-barSpan)/2
	barTop := fcTop + (fcSize-barH)/2
	p.Fill(ui.Rect{X: barLeft, Y: barTop, W: barW, H: barH}, redInk, 0)
	p.Fill(ui.Rect{X: barLeft + barSpan - barW, Y: barTop, W: barW, H: barH}, redInk, 0)

	dotSize := u * 4
	p.Fill(ui.Rect{
		X: fcX + (fcSize-dotSize)/2,
		Y: fcTop + (fcSize-dotSize)/2,
		W: dotSize,
		H: dotSize,
	}, redInk, dotSize/2)

	// Hockey stick.
	stickW := u * 20
	stickLeft := -w * 0.03
	stickTop := h * 0.32
	if wide {
		stickW = min(u*19, h*0.28)
		stickLeft = w * 0.04
		stickTop = h * 0.16
	}
	drawPropWithShadow(p, assets.Stick, ui.Rect{
		X: stickLeft, Y: stickTop, W: stickW, H: stickW * (524.0 / 210.0),
	}, 21, u*0.30, u*0.60)

	diam := float32(10)
	puck1Left, puck1Top := w*0.06, h*0.68
	puck2Right := w * 0.12
	if wide {
		diam = 8
		puck1Left, puck1Top = w*0.17, h*0.74
		puck2Right = w * 0.18
	}
	drawHockeyPuck(p, u, diam, puck1Left, puck1Top, 0)
	drawHockeyPuck(p, u, diam, w-puck2Right-u*diam, finishEdgeY+h*0.10, -14)
}

func drawPoolBall(p *ui.Painter, u, diamFactor float32, col s.Color, num string, x, y, rotDeg float32) {
	size := u * diamFactor
	rad := size / 2
	rect := ui.Rect{X: x, Y: y, W: size, H: size}

	p.Transform(ui.Rotation(rotDeg).Around(x+rad, y+rad), func() {
		p.Shadow(rect, rad, u*0.50, u*0.90, u*0.74, 0, s.Hex("#062d2470"))
		p.Shadow(rect, rad, u*0.25, u*0.48, u*0.30, 0, s.Hex("#00281678"))
		p.Fill(rect, col, rad)
		p.FillRadialGradient(rect, ballShadeGrad, rad)
		p.FillRadialGradient(rect, ballSpecGrad, rad)
		p.InsetShadow(rect, rad, 0, -u*0.2, u*0.3, 0, s.Hex("#ffffff33"))

		if num != "" {
			badgeSize := size * 0.48
			badgeRect := ui.Rect{
				X: x + (size-badgeSize)/2,
				Y: y + (size-badgeSize)/2,
				W: badgeSize,
				H: badgeSize,
			}
			p.FillGradient(badgeRect, ballBadgeGrad, badgeSize/2)
			tl := p.ShapeText(num, s.Of(s.FontSize(u*2.9), s.FontWeight(s.Black)), 0)
			p.Text(tl, x+(size-tl.Width)/2, y+(size-tl.Height)/2, s.Hex("#212b32"))
		}
	})
}

func drawFeltProps(p *ui.Painter, assets *AssetBank, w, h, u float32, wide bool, finishEdgeY float32) {
	// Pool cue.
	cueLeft := w * 0.02
	cueTop := h * 0.20
	cueH := h * 0.52
	if wide {
		cueLeft = w * 0.09
		cueTop = h * 0.09
		cueH = h * 0.81
	}
	cueW := u * 2
	cueRect := ui.Rect{X: cueLeft, Y: cueTop, W: cueW, H: cueH}
	p.Transform(ui.Rotation(14).Around(cueRect.X+cueRect.W/2, cueRect.Y+cueRect.H/2), func() {
		p.Shadow(cueRect, u*0.4, u*0.22, u*0.26, u*0.28, 0, s.Hex("#001e1388"))
		p.FillGradient(cueRect, cueBandsGrad, u*0.4)
		p.FillGradient(cueRect, cueShadeGrad, u*0.4)
	})

	diam := float32(11)
	b8Right := w * 0.07
	b1Right := w * 0.01
	b1YOff := u * 11
	b3Left, b3Top := w*0.03, h*0.68
	bwRight, bwTop := w*0.04, h*0.76
	b4Left := w * 0.09
	if wide {
		diam = 9
		b8Right = w * 0.14
		b1Right = w * 0.06
		b1YOff = u * 6
		b3Left, b3Top = w*0.17, h*0.59
		bwRight, bwTop = w*0.22, h*0.71
		b4Left = w * 0.20
	}
	ballSize := u * diam
	drawPoolBall(p, u, diam, s.Hex("#0e151b"), "8", w-b8Right-ballSize, h*0.32, 22)
	drawPoolBall(p, u, diam, s.Hex("#ffb300"), "1", w-b1Right-ballSize, h*0.32+b1YOff, -29)
	drawPoolBall(p, u, diam, s.Hex("#e32727"), "3", b3Left, b3Top, -19)
	drawPoolBall(p, u, diam, s.Hex("#fffbea"), "", w-bwRight-ballSize, bwTop, 0)
	drawPoolBall(p, u, diam, s.Hex("#7142bb"), "4", b4Left, finishEdgeY+h*0.07, 35)
}

func drawTrackAndCar(p *ui.Painter, assets *AssetBank, st SceneState) {
	w := float32(st.Layout.Width)
	h := float32(st.Layout.Height)
	scale := st.Layout.Scale
	lane := float32(st.Layout.Lane)
	f := float32(st.Camera.Factor)
	ground := float32(st.Camera.Ground)
	goal := float32(st.Camera.Goal)

	trackXf := ui.Scaling(f, f).Then(ui.Translation(w/2, ground))
	p.Transform(trackXf, func() {
		// Lane wash.
		washRect := ui.Rect{
			X: -lane / 2,
			Y: -ground / f,
			W: lane,
			H: h / f,
		}
		p.FillGradient(washRect, laneWashGrad, 0)

		// Dashed sidelines.
		dash := min(float32(23), h*0.023)
		step := 1.85 * dash
		marking := s.Hex("#fffbed")
		if st.Surface == SurfaceIce {
			marking = s.Hex("#4a80a3")
		}
		startDashY := -float32(math.Ceil(float64(ground/(f*step)))) * step
		endDashY := (h - ground) / f
		for _, side := range []float32{-1, 1} {
			x := (lane / 2) * side
			col := marking
			if st.Failure == FailureSide && ((side > 0 && st.Pose.X > 0) || (side < 0 && st.Pose.X < 0)) {
				col = s.Hex("#d62d1f")
			}
			for y := startDashY; y < endDashY; y += step {
				v := (ground + y*f) / h
				fade := min(1, min((v-0.12)*5, (1-v)*5))
				if fade <= 0 {
					continue
				}
				p.Fill(ui.Rect{X: x - 1.6, Y: y, W: 3.2, H: dash}, col.Alpha(0.85*fade), 0)
			}
		}

		// Start line + "起点" label before launch.
		if !st.Launched {
			startLineY := goal - float32(DistancePastLine(st.Origin.Pose, st.Origin.Target)*scale)
			p.Fill(ui.Rect{X: -lane / 2, Y: startLineY - 1, W: lane, H: 2}, marking.Alpha(0.85), 0)
			if w > 600 {
				labelColor := s.Hex("#865325")
				switch st.Surface {
				case SurfaceFelt:
					labelColor = s.Hex("#fffbe9")
				case SurfaceIce:
					labelColor = s.Hex("#2d5176")
				}
				labelSize := max(float32(12), min(float32(17), h*0.018))
				tl := p.ShapeText("起点", s.Of(s.FontSize(labelSize), s.FontWeight(s.Bold)), 0)
				p.Text(tl, -lane/2-11-tl.Width, startLineY-tl.Height*0.52, labelColor.Alpha(0.85))
			}
		}

		// Finish line after launch.
		if st.Launched {
			finAlpha := min(float32(1), max(float32(0), ((ground+goal*f)/h)*10-1.5))
			if finAlpha > 0 {
				length := lane * 0.57
				finCol := s.Hex("#d62d1f")
				if st.Surface == SurfaceFelt {
					finCol = s.Hex("#ff705b")
				}
				finCol = finCol.Alpha(finAlpha)
				p.Fill(ui.Rect{X: -length, Y: goal - 1, W: 2 * length, H: 2}, finCol, 0)
				for _, side := range []float32{-1, 1} {
					p.Fill(ui.Rect{X: side*length - 3.5, Y: goal - 3.5, W: 7, H: 7}, finCol, 3.5)
				}
			}
		}
	})

	// Table cliff edge & diagonal caution stripe.
	edgeY := ground + (goal-float32(EdgeDistance*scale))*f
	drawTableEdge(p, edgeY, w, lane*f)

	// Target distance banner before launch.
	if !st.Launched {
		bannerSize := max(float32(16), min(float32(24), h*0.026))
		bannerCol := s.Hex("#a1281b")
		switch st.Surface {
		case SurfaceFelt:
			bannerCol = s.Hex("#ffeb94")
		case SurfaceIce:
			bannerCol = s.Hex("#123e69")
		}
		distMeters := -DistancePastLine(st.Origin.Pose, st.Origin.Target) / 1000.0
		msg := fmt.Sprintf("↑  目标线  %.2f m", distMeters)
		tl := p.ShapeText(msg, s.Of(s.FontSize(bannerSize), s.FontWeight(800)), 0)
		p.Text(tl, (w-tl.Width)/2, h*0.265-tl.Height*0.78, bannerCol)
	}

	// Car + aiming arrow.
	p.Transform(trackXf, func() {
		carH := float32(CarLength * scale)
		carW := carH * (18.0 / 31.0)
		liftScale := float32(1 + st.Lift*0.09)
		angleDeg := float32(st.Pose.Angle * 180 / math.Pi)

		p.Transform(ui.Translation(float32(st.Pose.X*scale), float32((st.Origin.Y-st.Pose.Y)*scale)), func() {
			p.Transform(ui.Scaling(liftScale, liftScale), func() {
				p.Transform(ui.Rotation(angleDeg), func() {
					// Aiming arrow ahead of car while charging.
					if st.Aiming {
						arrowCol := s.Hex("#22334cbc")
						if st.Surface == SurfaceFelt {
							arrowCol = s.Hex("#fffbe9")
						}
						tip := -carH * 1.38
						var arrow ui.Path
						arrow.MoveTo(0, -carH*1.07).LineTo(0, tip)
						arrow.MoveTo(-7, tip+8).LineTo(0, tip).LineTo(7, tip+8)
						p.StrokePath(&arrow, 3, arrowCol)
					}

					// Fall-off cliff transform & opacity.
					fallXf := ui.Identity
					alpha := float32(1)
					if st.Fall > 0 {
						fl := st.Fall
						dropY := float32(-float64(carH) * (0.95*fl + 0.35*fl*fl))
						sx := float32(1 - 0.4*fl)
						sy := float32(max(0.01, math.Cos(fl*math.Pi/2)))
						// Match renderer.ts: translate(0, dropY) then scale(sx, sy).
						fallXf = ui.Scaling(sx, sy).Then(ui.Translation(0, dropY))
						alpha = float32(max(0, 1-fl*fl*fl))
					}

					if st.Sprite == nil || st.Sprite.Bitmap == nil || alpha <= 0.002 {
						return
					}

					p.Transform(fallXf, func() {
						dst := ui.Rect{X: -carW / 2, Y: -carH, W: carW, H: carH}

						// Drop shadow in screen-ish offset rotated back into car space.
						if st.Sprite.Shadow != nil {
							bw, bh := st.Sprite.Bitmap.Size()
							sw, sh := st.Sprite.Shadow.Size()
							if bw > 0 && bh > 0 {
								padX := float32(sw-bw) / (2 * float32(bw)) * carW
								padY := float32(sh-bh) / (2 * float32(bh)) * carH
								offX := carH * 0.016
								offY := carH * float32(0.045+st.Lift*0.1)
								rad := -st.Pose.Angle
								cos, sin := float32(math.Cos(rad)), float32(math.Sin(rad))
								ldx := offX*cos - offY*sin
								ldy := offX*sin + offY*cos
								shadowDst := ui.Rect{
									X: dst.X - padX + ldx,
									Y: dst.Y - padY + ldy,
									W: dst.W + padX*2,
									H: dst.H + padY*2,
								}
								srcAll := ui.Rect{W: float32(sw), H: float32(sh)}
								opts := ui.ImageOptions{}
								if alpha < 0.999 {
									opts.Tint = s.RGBA(255, 255, 255, alpha)
								}
								p.ImageRegion(st.Sprite.Shadow, srcAll, shadowDst, opts)
							}
						}

						bw, bh := st.Sprite.Bitmap.Size()
						srcAll := ui.Rect{W: float32(bw), H: float32(bh)}
						opts := ui.ImageOptions{}
						if alpha < 0.999 {
							opts.Tint = s.RGBA(255, 255, 255, alpha)
						}
						p.ImageRegion(st.Sprite.Bitmap, srcAll, dst, opts)
					})
				})
			})
		})
	})
}

func drawTableEdge(p *ui.Painter, y, width, lane float32) {
	if y <= 0 {
		return
	}
	// Floor backdrop above the cliff edge.
	gradTop := y - 160
	if gradTop > 0 {
		p.Fill(ui.Rect{X: 0, Y: 0, W: width, H: gradTop + 1}, s.Hex("#384759"), 0)
	}
	p.Clip(ui.Rect{X: 0, Y: 0, W: width, H: y}, 0, func() {
		p.FillGradient(ui.Rect{X: 0, Y: gradTop, W: width, H: 160}, cliffFloorGrad, 0)
	})

	// Tabletop bevel lip.
	p.Fill(ui.Rect{X: 0, Y: y, W: width, H: 3}, s.Hex("#9b5a2f"), 0)
	p.Fill(ui.Rect{X: 0, Y: y + 3, W: width, H: 2}, s.Hex("#ffe4af"), 0)

	// Yellow/navy hazard tape across the lane.
	stripe := max(float32(6), lane*0.025)
	tapeRect := ui.Rect{X: (width - lane) / 2, Y: y, W: lane, H: stripe}
	p.Clip(tapeRect, 0, func() {
		p.Fill(tapeRect, s.Hex("#ffbe34"), 0)
		skew := ui.Matrix{A: 1, C: -0.7, D: 1}.Then(ui.Translation(tapeRect.X, tapeRect.Y))
		p.Transform(skew, func() {
			for x := -stripe * 2; x < lane+stripe*2; x += stripe * 2 {
				p.Fill(ui.Rect{X: x, Y: 0, W: stripe, H: stripe}, s.Hex("#263246"), 0)
			}
		})
	})
}
