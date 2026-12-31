package main

import (
	"bytes"
	"compress/zlib"
	"encoding/binary"
	"fmt"
	"image"
	"image/color"
	"io"
	"math"
	"regexp"
	"strconv"
	"strings"

	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
	_ "golang.org/x/image/webp"

	"justover"
)

type CarSprite struct {
	SVG    *ui.SVG
	Bitmap *ui.Bitmap
	Shadow *ui.Bitmap
}

type PropSprite struct {
	Bitmap *ui.Bitmap
	Shadow *ui.Bitmap
}

type AssetBank struct {
	MapleTex *ui.Bitmap
	IceTex   *ui.Bitmap
	FeltTex  *ui.Bitmap

	Logo         PropSprite
	Notebook     PropSprite
	Pencil       PropSprite
	PencilFinish PropSprite
	Stick        PropSprite

	NoteFontLoaded bool

	carTemplates map[Model]string
	liveryCache  map[string]*CarSprite

	TrophyHandles *ui.Path
	TrophyCup     *ui.Path
	TrophyStar    *ui.Path
	CarIcon       *ui.Path
	SpeakerBody   *ui.Path
	SpeakerOn     *ui.Path
	SpeakerOff    *ui.Path
	HelpIcon      *ui.Path
	LockShackle   *ui.Path
	CloseIcon     *ui.Path
	HintArrow     *ui.Path
	MemoSquiggle  *ui.Path
	CheckMark     *ui.Path
}

func LoadAssets() (*AssetBank, error) {
	bank := &AssetBank{
		carTemplates:  make(map[Model]string, 3),
		liveryCache:   make(map[string]*CarSprite),
		TrophyHandles: ui.MustParsePath("M9 6H2Q2 17 12 17M23 6H30Q30 17 20 17M14 18L13 24L9 26V28H23V26L19 24L18 18"),
		TrophyCup:     ui.MustParsePath("M7 3H25Q25 20 16 20T7 3Z"),
		TrophyStar:    ui.MustParsePath("m16 6 1.6 3 3.4.6-2.5 2.4.6 3.4-3.1-1.6-3.1 1.6.6-3.4L11 9.6l3.4-.6Z"),
		CarIcon:       ui.MustParsePath("M3 10l2.6-5h12.8l2.6 5M3 10h18l1 3v5H2v-5ZM5 14h2m10 0h2M4 18v2m16-2v2"),
		SpeakerBody:   ui.MustParsePath("M3 9H7L12 5V19L7 15H3Z"),
		SpeakerOn:     ui.MustParsePath("M16 8Q20 12 16 16M19 5Q26 12 19 19"),
		SpeakerOff:    ui.MustParsePath("M16 10L21 15M21 10L16 15"),
		HelpIcon:      ui.MustParsePath("M7.7 8A4.35 4.25 0 1 1 14 12Q12 13 12 15M12 19V19.2"),
		LockShackle:   ui.MustParsePath("M7 10V7a5 5 0 0 1 10 0v3M12 15v2"),
		CloseIcon:     ui.MustParsePath("M6 6L18 18M6 18L18 6"),
		HintArrow:     ui.MustParsePath("M15 3V7M15 16V22M15 31V48L4 37M15 48L26 37"),
		MemoSquiggle:  ui.MustParsePath("M3 10Q46 1 116 5Q44 7 30 13"),
		CheckMark:     ui.MustParsePath("M4 10.5L8.2 14.5L16 6"),
	}

	var err error
	if bank.MapleTex, err = decodeEmbeddedBitmap("public/maple.webp"); err != nil {
		return nil, err
	}
	if bank.IceTex, err = decodeEmbeddedBitmap("public/ice.webp"); err != nil {
		return nil, err
	}
	if bank.FeltTex, err = decodeEmbeddedBitmap("public/felt.webp"); err != nil {
		return nil, err
	}

	if woff, err := justover.PublicFS.ReadFile("public/note.woff"); err == nil {
		if ttf, err := woffToTTF(woff); err == nil {
			if err := ui.RegisterFont(ttf, "Note"); err == nil {
				bank.NoteFontLoaded = true
			}
		}
	}

	logoData, err := justover.PublicFS.ReadFile("public/logo.svg")
	if err != nil {
		return nil, err
	}
	bank.Logo, err = makePropSprite(logoData, 880, 208, color.NRGBA{0x7b, 0x47, 0x1e, 0x40}, 4)
	if err != nil {
		return nil, err
	}

	padData, err := justover.PublicFS.ReadFile("public/notebook.svg")
	if err != nil {
		return nil, err
	}
	bank.Notebook, err = makePropSprite([]byte(expandNotebookPatterns(string(padData))), 680, 748, color.NRGBA{0x70, 0x30, 0x04, 0x50}, 9)
	if err != nil {
		return nil, err
	}

	pencilData, err := justover.PublicFS.ReadFile("public/pencil.svg")
	if err != nil {
		return nil, err
	}
	bank.Pencil, err = makePropSprite(pencilData, 68, 814, color.NRGBA{0x70, 0x30, 0x04, 0x75}, 6)
	if err != nil {
		return nil, err
	}
	bank.PencilFinish, err = makePropSprite([]byte(hueRotateSVGColors(string(pencilData), 175)), 68, 814, color.NRGBA{0x70, 0x30, 0x04, 0x75}, 6)
	if err != nil {
		return nil, err
	}

	stickData, err := justover.PublicFS.ReadFile("public/stick.svg")
	if err != nil {
		return nil, err
	}
	bank.Stick, err = makePropSprite([]byte(expandStickPatterns(string(stickData))), 420, 1048, color.NRGBA{0x19, 0x3a, 0x59, 0x63}, 8)
	if err != nil {
		return nil, err
	}

	for _, m := range []Model{ModelCoupe, ModelTruck, ModelRacer} {
		raw, err := justover.ArtFS.ReadFile("src/art/" + string(m) + ".svg")
		if err != nil {
			return nil, err
		}
		text := string(raw)
		if m == ModelTruck {
			text = expandTruckPatterns(text)
		}
		bank.carTemplates[m] = text
	}

	return bank, nil
}

func decodeEmbeddedBitmap(path string) (*ui.Bitmap, error) {
	data, err := justover.PublicFS.ReadFile(path)
	if err != nil {
		return nil, err
	}
	return ui.DecodeBitmap(data)
}

func makePropSprite(svgData []byte, w, h int, shadowColor color.NRGBA, blurRadius int) (PropSprite, error) {
	parsed, err := ui.ParseSVG(svgData)
	if err != nil {
		return PropSprite{}, err
	}
	rgba := parsed.Image(w, h, color.RGBA{})
	return PropSprite{
		Bitmap: ui.NewBitmap(rgba),
		Shadow: makeDropShadowBitmap(rgba, shadowColor, blurRadius),
	}, nil
}

func (a *AssetBank) SurfaceTexture(surf Surface) *ui.Bitmap {
	switch surf {
	case SurfaceIce:
		return a.IceTex
	case SurfaceFelt:
		return a.FeltTex
	default:
		return a.MapleTex
	}
}

func (a *AssetBank) Livery(model Model, paint Paint, num string) *CarSprite {
	digits := num
	if digits == "" {
		digits = "0"
	}
	key := string(model) + ":" + string(paint) + ":" + digits
	if cached, ok := a.liveryCache[key]; ok {
		return cached
	}

	raw := a.carTemplates[model]
	if raw == "" {
		return nil
	}
	svgStr := buildLiverySVG(raw, paintHue(paint), digits)
	parsed, err := ui.ParseSVG([]byte(svgStr))
	if err != nil {
		return nil
	}
	rgba := parsed.Image(360, 620, color.RGBA{})
	sprite := &CarSprite{
		SVG:    parsed,
		Bitmap: ui.NewBitmap(rgba),
		Shadow: makeDropShadowBitmap(rgba, color.NRGBA{0x48, 0x21, 0x0a, 0xc4}, 14),
	}
	a.liveryCache[key] = sprite
	return sprite
}

var hslVarRe = regexp.MustCompile(`hsl\(\s*var\(--hue,\s*4\)\s*,\s*([0-9.]+)%\s*,\s*([0-9.]+)%\s*\)`)

func buildLiverySVG(raw string, hue float64, digits string) string {
	recolored := hslVarRe.ReplaceAllStringFunc(raw, func(match string) string {
		parts := hslVarRe.FindStringSubmatch(match)
		if len(parts) != 3 {
			return match
		}
		sat, _ := strconv.ParseFloat(parts[1], 64)
		lig, _ := strconv.ParseFloat(parts[2], 64)
		return hslToHex(hue, sat, lig)
	})
	fontSize := "50"
	textY := "188"
	if len(digits) == 2 {
		fontSize = "39"
		textY = "184"
	}
	out := strings.Replace(recolored, `y="170" dy=".36em"`, `y="`+textY+`"`, 1)
	out = strings.Replace(out, `font-size="50"`, `font-size="`+fontSize+`"`, 1)
	out = strings.Replace(out, ">7</text>", ">"+digits+"</text>", 1)
	return out
}

func PaintSwatchColor(p Paint) s.Color {
	r, g, b := hslToRGB(paintHue(p), 88, 52)
	return s.RGB(r, g, b)
}

func hslToRGB(h, sPct, lPct float64) (uint8, uint8, uint8) {
	hue := math.Mod(math.Mod(h, 360)+360, 360)
	sat := sPct / 100
	lig := lPct / 100
	c := (1 - math.Abs(2*lig-1)) * sat
	x := c * (1 - math.Abs(math.Mod(hue/60, 2)-1))
	m := lig - c/2

	var r, g, b float64
	switch {
	case hue < 60:
		r, g, b = c, x, 0
	case hue < 120:
		r, g, b = x, c, 0
	case hue < 180:
		r, g, b = 0, c, x
	case hue < 240:
		r, g, b = 0, x, c
	case hue < 300:
		r, g, b = x, 0, c
	default:
		r, g, b = c, 0, x
	}
	clamp := func(v float64) uint8 {
		n := math.Round((v + m) * 255)
		if n < 0 {
			return 0
		}
		if n > 255 {
			return 255
		}
		return uint8(n)
	}
	return clamp(r), clamp(g), clamp(b)
}

func hslToHex(h, sPct, lPct float64) string {
	r, g, b := hslToRGB(h, sPct, lPct)
	return fmt.Sprintf("#%02x%02x%02x", r, g, b)
}

var hexColorRe = regexp.MustCompile(`#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b`)

// hueRotateSVGColors applies CSS filter: hue-rotate(deg) matrix to hex colors.
func hueRotateSVGColors(src string, degrees float64) string {
	rad := degrees * math.Pi / 180
	cos := math.Cos(rad)
	sin := math.Sin(rad)
	m := [9]float64{
		0.213 + cos*0.787 - sin*0.213, 0.715 - cos*0.715 - sin*0.715, 0.072 - cos*0.072 + sin*0.928,
		0.213 - cos*0.213 + sin*0.143, 0.715 + cos*0.285 + sin*0.140, 0.072 - cos*0.072 - sin*0.283,
		0.213 - cos*0.213 - sin*0.787, 0.715 - cos*0.715 + sin*0.715, 0.072 + cos*0.928 + sin*0.072,
	}
	return hexColorRe.ReplaceAllStringFunc(src, func(tok string) string {
		h := tok[1:]
		if len(h) == 3 {
			h = string([]byte{h[0], h[0], h[1], h[1], h[2], h[2]})
		}
		rv, _ := strconv.ParseUint(h[0:2], 16, 8)
		gv, _ := strconv.ParseUint(h[2:4], 16, 8)
		bv, _ := strconv.ParseUint(h[4:6], 16, 8)
		rf, gf, bf := float64(rv), float64(gv), float64(bv)
		clamp := func(v float64) uint8 {
			if v < 0 {
				return 0
			}
			if v > 255 {
				return 255
			}
			return uint8(math.Round(v))
		}
		nr := clamp(m[0]*rf + m[1]*gf + m[2]*bf)
		ng := clamp(m[3]*rf + m[4]*gf + m[5]*bf)
		nb := clamp(m[6]*rf + m[7]*gf + m[8]*bf)
		return fmt.Sprintf("#%02x%02x%02x", nr, ng, nb)
	})
}

// MyGo's SVG renderer does not support <pattern>, so expand the 3 small patterns
// into clipped vector primitives to preserve exact visual fidelity.
func expandNotebookPatterns(src string) string {
	var grid strings.Builder
	grid.WriteString(`<clipPath id="gridClip"><path d="M1 51H331V350Q331 358 323 358H0Z"/></clipPath>`)
	grid.WriteString(`<clipPath id="spiralClip"><rect x="0" y="0" width="319" height="52"/></clipPath>`)

	patternBlockStart := strings.Index(src, `<pattern id="grid"`)
	paperStart := strings.Index(src, `<linearGradient id="paper"`)
	if patternBlockStart >= 0 && paperStart > patternBlockStart {
		src = src[:patternBlockStart] + src[paperStart:]
	}
	spiralStart := strings.Index(src, `<pattern id="spiral"`)
	defsEnd := strings.Index(src, `</defs>`)
	if spiralStart >= 0 && defsEnd > spiralStart {
		src = src[:spiralStart] + grid.String() + src[defsEnd:]
	}

	var gridLines strings.Builder
	gridLines.WriteString(`<g clip-path="url(#gridClip)" stroke="#96b3cf" stroke-width=".95" fill="none"><path d="`)
	for x := 0; x <= 340; x += 17 {
		fmt.Fprintf(&gridLines, "M%d 51V358", x)
	}
	for y := 51; y <= 358; y += 17 {
		fmt.Fprintf(&gridLines, "M0 %dH331", y)
	}
	gridLines.WriteString(`"/></g>`)

	var spiralRings strings.Builder
	spiralRings.WriteString(`<g clip-path="url(#spiralClip)">`)
	for x := 0; x < 336; x += 24 {
		fmt.Fprintf(&spiralRings,
			`<g transform="translate(%d 0)"><circle cx="12" cy="37" r="5" fill="#544636"/><rect x="11" y="6" width="5" height="34" rx="3" fill="#372416" opacity=".34"/><rect x="9" y="3" width="6" height="35" rx="3" fill="url(#wire)"/></g>`,
			x,
		)
	}
	spiralRings.WriteString(`</g>`)

	src = strings.Replace(src, `<path fill="url(#grid)" d="M1 51H331V350Q331 358 323 358H0Z"/>`, gridLines.String(), 1)
	src = strings.Replace(src, `<path fill="url(#spiral)" d="M0 0H319V52H0Z"/>`, spiralRings.String(), 1)
	return src
}

func expandStickPatterns(src string) string {
	patStart := strings.Index(src, `<pattern id="wrap"`)
	defsEnd := strings.Index(src, `</defs>`)
	if patStart >= 0 && defsEnd > patStart {
		clip := `<clipPath id="wrapClip"><path d="M67 433L172 459L157 511L54 481Z"/></clipPath>`
		src = src[:patStart] + clip + src[defsEnd:]
	}
	var wrap strings.Builder
	wrap.WriteString(`<g clip-path="url(#wrapClip)"><rect x="45" y="425" width="135" height="95" fill="#f9f7ec"/><g transform="rotate(15)">`)
	for x := 156; x <= 320; x += 13 {
		fmt.Fprintf(&wrap, `<rect x="%d" y="380" width="2" height="120" fill="#d1d5d9"/>`, x)
	}
	wrap.WriteString(`</g></g>`)
	return strings.Replace(src, `<path d="M67 433L172 459L157 511L54 481Z" fill="url(#wrap)"/>`, wrap.String(), 1)
}

func expandTruckPatterns(src string) string {
	patStart := strings.Index(src, `<pattern id="tread"`)
	sideStart := strings.Index(src, `<g id="side">`)
	if patStart >= 0 && sideStart > patStart {
		clips := `<clipPath id="tireTop"><rect x="9" y="30" width="39" height="74" rx="9"/></clipPath>` +
			`<clipPath id="tireBot"><rect x="9" y="200" width="39" height="74" rx="9"/></clipPath>`
		src = src[:patStart] + clips + src[sideStart:]
	}

	buildTread := func(clipID string, y0, y1 int) string {
		var b strings.Builder
		fmt.Fprintf(&b, `<g clip-path="url(#%s)"><path d="`, clipID)
		for y := y0; y <= y1; y += 10 {
			for x := 0; x <= 56; x += 14 {
				fmt.Fprintf(&b, "M%d %dl7 4 7-4", x, y+2)
			}
		}
		b.WriteString(`" stroke="#121416" fill="none" stroke-width="4"/></g>`)
		return b.String()
	}

	topOrig := `<rect x="9" y="30" width="39" height="74" rx="9" fill="url(#tread)" stroke="#161a23" stroke-width="3"/>`
	topRepl := `<rect x="9" y="30" width="39" height="74" rx="9" fill="#36373b"/>` +
		buildTread("tireTop", 20, 110) +
		`<rect x="9" y="30" width="39" height="74" rx="9" fill="none" stroke="#161a23" stroke-width="3"/>`

	botOrig := `<rect x="9" y="200" width="39" height="74" rx="9" fill="url(#tread)" stroke="#161a23" stroke-width="3"/>`
	botRepl := `<rect x="9" y="200" width="39" height="74" rx="9" fill="#36373b"/>` +
		buildTread("tireBot", 190, 280) +
		`<rect x="9" y="200" width="39" height="74" rx="9" fill="none" stroke="#161a23" stroke-width="3"/>`

	src = strings.Replace(src, topOrig, topRepl, 1)
	src = strings.Replace(src, botOrig, botRepl, 1)
	return src
}

// makeDropShadowBitmap blurs src's alpha channel into a padded shadow bitmap
// so drop-shadows can be blitted on the GPU at zero per-frame blur cost.
func makeDropShadowBitmap(src *image.RGBA, col color.NRGBA, radius int) *ui.Bitmap {
	sb := src.Bounds()
	w, h := sb.Dx(), sb.Dy()
	pad := radius * 2
	ow, oh := w+pad*2, h+pad*2

	alpha := make([]float32, ow*oh)
	for y := 0; y < h; y++ {
		srcRow := y * src.Stride
		dstRow := (y + pad) * ow
		for x := 0; x < w; x++ {
			alpha[dstRow+x+pad] = float32(src.Pix[srcRow+x*4+3]) / 255.0
		}
	}

	tmp := make([]float32, ow*oh)
	for pass := 0; pass < 2; pass++ {
		boxBlurH(alpha, tmp, ow, oh, radius)
		boxBlurV(tmp, alpha, ow, oh, radius)
	}

	out := image.NewRGBA(image.Rect(0, 0, ow, oh))
	baseA := float32(col.A) / 255.0
	for y := 0; y < oh; y++ {
		row := y * ow
		outRow := y * out.Stride
		for x := 0; x < ow; x++ {
			a := alpha[row+x] * baseA
			if a <= 0.002 {
				continue
			}
			if a > 1 {
				a = 1
			}
			// Premultiplied RGBA for ui.NewBitmap.
			out.Pix[outRow+x*4+0] = uint8(float32(col.R) * a)
			out.Pix[outRow+x*4+1] = uint8(float32(col.G) * a)
			out.Pix[outRow+x*4+2] = uint8(float32(col.B) * a)
			out.Pix[outRow+x*4+3] = uint8(255 * a)
		}
	}
	return ui.NewBitmap(out)
}

func boxBlurH(src, dst []float32, w, h, r int) {
	if r <= 0 {
		copy(dst, src)
		return
	}
	inv := 1.0 / float32(2*r+1)
	for y := 0; y < h; y++ {
		row := y * w
		var sum float32
		for x := -r; x <= r; x++ {
			cx := max(0, min(w-1, x))
			sum += src[row+cx]
		}
		for x := 0; x < w; x++ {
			dst[row+x] = sum * inv
			addX := min(w-1, x+r+1)
			remX := max(0, x-r)
			sum += src[row+addX] - src[row+remX]
		}
	}
}

func boxBlurV(src, dst []float32, w, h, r int) {
	if r <= 0 {
		copy(dst, src)
		return
	}
	inv := 1.0 / float32(2*r+1)
	for x := 0; x < w; x++ {
		var sum float32
		for y := -r; y <= r; y++ {
			cy := max(0, min(h-1, y))
			sum += src[cy*w+x]
		}
		for y := 0; y < h; y++ {
			dst[y*w+x] = sum * inv
			addY := min(h-1, y+r+1)
			remY := max(0, y-r)
			sum += src[addY*w+x] - src[remY*w+x]
		}
	}
}

// woffToTTF unpacks WOFF 1.0 into a standard SFNT/TTF byte slice for ui.RegisterFont.
func woffToTTF(woff []byte) ([]byte, error) {
	if len(woff) < 44 || string(woff[:4]) != "wOFF" {
		return nil, fmt.Errorf("not a WOFF 1.0 font")
	}
	flavor := binary.BigEndian.Uint32(woff[4:8])
	numTables := int(binary.BigEndian.Uint16(woff[12:14]))
	if len(woff) < 44+numTables*20 {
		return nil, fmt.Errorf("truncated WOFF table directory")
	}

	type tableEntry struct {
		tag      uint32
		checksum uint32
		data     []byte
		offset   uint32
	}
	entries := make([]tableEntry, numTables)
	for i := 0; i < numTables; i++ {
		off := 44 + i*20
		tag := binary.BigEndian.Uint32(woff[off : off+4])
		tOff := binary.BigEndian.Uint32(woff[off+4 : off+8])
		compLen := binary.BigEndian.Uint32(woff[off+8 : off+12])
		origLen := binary.BigEndian.Uint32(woff[off+12 : off+16])
		checksum := binary.BigEndian.Uint32(woff[off+16 : off+20])
		if int(tOff+compLen) > len(woff) {
			return nil, fmt.Errorf("WOFF table out of bounds")
		}
		raw := woff[tOff : tOff+compLen]
		var data []byte
		if compLen < origLen {
			zr, err := zlib.NewReader(bytes.NewReader(raw))
			if err != nil {
				return nil, err
			}
			data, err = io.ReadAll(zr)
			_ = zr.Close()
			if err != nil {
				return nil, err
			}
		} else {
			data = raw
		}
		entries[i] = tableEntry{tag: tag, checksum: checksum, data: data}
	}

	headerLen := 12 + numTables*16
	cursor := uint32(headerLen)
	for i := range entries {
		entries[i].offset = cursor
		padded := (uint32(len(entries[i].data)) + 3) &^ 3
		cursor += padded
	}

	out := make([]byte, cursor)
	binary.BigEndian.PutUint32(out[0:4], flavor)
	binary.BigEndian.PutUint16(out[4:6], uint16(numTables))

	entrySelector := uint16(0)
	searchRange := uint16(16)
	for int(searchRange)*2 <= numTables*16 {
		searchRange *= 2
		entrySelector++
	}
	rangeShift := uint16(numTables*16) - searchRange
	binary.BigEndian.PutUint16(out[6:8], searchRange)
	binary.BigEndian.PutUint16(out[8:10], entrySelector)
	binary.BigEndian.PutUint16(out[10:12], rangeShift)

	for i, e := range entries {
		rec := 12 + i*16
		binary.BigEndian.PutUint32(out[rec:rec+4], e.tag)
		binary.BigEndian.PutUint32(out[rec+4:rec+8], e.checksum)
		binary.BigEndian.PutUint32(out[rec+8:rec+12], e.offset)
		binary.BigEndian.PutUint32(out[rec+12:rec+16], uint32(len(e.data)))
		copy(out[e.offset:], e.data)
	}
	return out, nil
}
