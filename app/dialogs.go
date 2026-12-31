package main

import (
	"fmt"
	"time"

	"github.com/egoist/mygo"
	s "github.com/egoist/mygo/style"
	"github.com/egoist/mygo/ui"
)

var (
	dialogFade = ui.Animate(&ui.Transition{
		Animation: ui.Animation{Duration: 150 * time.Millisecond, Ease: ui.EaseOut},
		Opacity:   true,
		Pose:      true,
	})
	dialogBackdropStyle = s.Of(
		s.Background(s.Hex("#39220b63")),
		s.Align(s.Center),
		s.Justify(s.Center),
		s.Padding(16),
	)
	dialogCardBase = s.Of(
		s.Radius(22),
		s.Background(s.Hex("#fff9e9")),
		s.Shadow(s.BoxShadow{Y: 18, Blur: 40, Color: s.Hex("#2b16064d")}),
		dialogFade,
		s.Enter(s.Opacity(0), s.Scale(0.96)),
		s.Exit(s.Opacity(0), s.Scale(0.97)),
	)
	navyPillButton = s.Of(
		s.Radius(999),
		s.Background(s.Hex("#22334c")),
		s.Align(s.Center),
		s.Justify(s.Center),
		s.Cursor(s.CursorPointer),
		s.Shadow(
			s.BoxShadow{Y: 4, Color: s.Hex("#0d1829")},
			s.BoxShadow{Y: 6, Blur: 12, Color: s.Hex("#5127004d")},
		),
		s.Pressed(
			s.Y(2),
			s.Shadow(s.BoxShadow{Y: 1, Color: s.Hex("#0d1829")}),
		),
		s.Disabled(s.Opacity(0.5), s.Cursor(s.CursorDefault)),
	)
)

func drawIconBox(size float32, viewBox float32, paint func(p *ui.Painter)) ui.Element {
	return ui.Box().IgnoreInput(true).Style(s.Width(size), s.Height(size), s.NoShrink(true)).Draw(func(p *ui.Painter, r ui.Rect) {
		sc := r.W / viewBox
		p.Transform(ui.Scaling(sc, sc).Then(ui.Translation(r.X, r.Y)), func() {
			paint(p)
		})
	})
}

func renderTrophyIcon(assets *AssetBank, size float32) {
	drawIconBox(size, 32, func(p *ui.Painter) {
		gold := s.Hex("#ffc634")
		ink := s.Hex("#67411b")
		p.FillPath(assets.TrophyHandles, gold)
		p.StrokePath(assets.TrophyHandles, 1.8, ink)
		p.FillPath(assets.TrophyCup, gold)
		p.StrokePath(assets.TrophyCup, 1.8, ink)
		p.FillPath(assets.TrophyStar, s.Hex("#fff7cc"))
	})
}

func renderCarIcon(assets *AssetBank, size float32, col s.Color) {
	drawIconBox(size, 24, func(p *ui.Painter) {
		p.StrokePath(assets.CarIcon, 2, col)
	})
}

func renderSoundIcon(assets *AssetBank, enabled *ui.Signal[bool], size float32, col s.Color) {
	var box ui.Element
	box = ui.Box().IgnoreInput(true).Ref(&box).Style(s.Width(size), s.Height(size), s.NoShrink(true)).Draw(func(p *ui.Painter, r ui.Rect) {
		sc := r.W / 24
		p.Transform(ui.Scaling(sc, sc).Then(ui.Translation(r.X, r.Y)), func() {
			p.FillPath(assets.SpeakerBody, col)
			p.StrokePath(assets.SpeakerBody, 2.4, col)
			if enabled.Peek() {
				p.StrokePath(assets.SpeakerOn, 2.4, col)
			} else {
				p.StrokePath(assets.SpeakerOff, 2.4, col)
			}
		})
	})
	ui.Effect(func() {
		enabled.Get()
		box.Repaint()
	})
}

func renderHelpIcon(assets *AssetBank, size float32, col s.Color) {
	drawIconBox(size, 24, func(p *ui.Painter) {
		p.StrokePath(assets.HelpIcon, 2.4, col)
	})
}

func renderLockIcon(assets *AssetBank, size float32, colFn func() s.Color) {
	var box ui.Element
	box = ui.Box().IgnoreInput(true).Ref(&box).Style(s.Width(size), s.Height(size), s.NoShrink(true)).Draw(func(p *ui.Painter, r ui.Rect) {
		sc := r.W / 24
		col := colFn()
		p.Transform(ui.Scaling(sc, sc).Then(ui.Translation(r.X, r.Y)), func() {
			p.Border(ui.Rect{X: 4, Y: 10, W: 16, H: 12}, col, 2.5, 3)
			p.StrokePath(assets.LockShackle, 2.5, col)
		})
	})
	ui.Effect(func() {
		colFn()
		box.Repaint()
	})
}

func renderCloseIcon(assets *AssetBank, size float32, col s.Color) {
	drawIconBox(size, 24, func(p *ui.Painter) {
		p.StrokePath(assets.CloseIcon, 2.5, col)
	})
}

func renderCheckMarkIcon(assets *AssetBank, size float32, col s.Color) {
	drawIconBox(size, 20, func(p *ui.Painter) {
		p.StrokePath(assets.CheckMark, 2.8, col)
	})
}

func renderGarageDialog(app *JustOverApp) {
	ui.DialogBase(app.garageOpen, func(backdrop, panel ui.Element) {
		c := ui.Current()
		winSize := c.Size()
		safeArea := c.SafeArea()

		initial := app.setup.Peek()
		draftSurface := ui.NewSignal(initial.Surface)
		draftShuffle := ui.NewSignal(initial.Shuffle)
		draftModel := ui.NewSignal(initial.Model)
		draftPaint := ui.NewSignal(initial.Paint)
		draftNumber := ui.NewSignal(initial.Number)

		compact := func() bool {
			sz := winSize.Get()
			return sz.Width < 460 || sz.Height < 690
		}
		swatchSize := func() float32 {
			if winSize.Get().Width < 400 {
				return 31
			}
			return 35
		}

		save := func() {
			clean := SanitizeCarNumber(draftNumber.Peek())
			if clean == "" {
				return
			}
			c.Blur()
			mygo.Haptics.Light()
			app.applyGarageSave(GarageSetup{
				Surface: draftSurface.Peek(),
				Shuffle: draftShuffle.Peek(),
				Model:   draftModel.Peek(),
				Paint:   draftPaint.Peek(),
				Number:  clean,
			})
		}

		closeDialog := func() {
			c.Blur()
			app.garageOpen.Set(false)
			app.focusStage()
		}

		backdrop.Style(
			dialogBackdropStyle,
			s.Dynamic(func() s.Attr {
				in := safeArea.Get()
				return s.Padding(in.Top+16, in.Right+16, in.Bottom+16, in.Left+16)
			}),
		)
		panel.Label("车库").Key("garage-dialog").Style(
			dialogCardBase,
			s.Width(456),
			s.MaxWidth(s.Fill),
			s.MaxHeight(s.Fill),
			s.Direction(s.Vertical),
			s.Dynamic(func() s.Attr {
				if compact() {
					return s.Padding(14, 16, 18, 16)
				}
				return s.Padding(20, 24, 24, 24)
			}),
		)

		// Header row.
		ui.Row().Style(s.Width(s.Fill), s.Align(s.Center), s.Justify(s.SpaceBetween)).Children(func() {
			ui.Text("车库").Style(
				s.FontWeight(800),
				s.TextColor(s.Hex("#202d41")),
				s.FontSize(func() float32 {
					if compact() {
						return 20
					}
					return 22
				}),
			)
			ui.ButtonBase().Key("close-garage").Label("取消").Style(
				s.Width(36),
				s.Height(36),
				s.Radius(18),
				s.Align(s.Center),
				s.Justify(s.Center),
				s.Cursor(s.CursorPointer),
				s.Hover(s.Background(s.Hex("#efe7d5"))),
				s.Pressed(s.Opacity(0.7)),
			).OnClick(closeDialog).Children(func() {
				renderCloseIcon(app.assets, 22, s.Hex("#202d41"))
			})
		})

		ui.ScrollView().KeyboardDismiss().Style(s.Shrink(1), s.Width(s.Fill)).Children(func() {
			// Surface section header.
			ui.Row().Style(
				s.Width(s.Fill),
				s.Align(s.Center),
				s.Justify(s.SpaceBetween),
				s.Dynamic(func() s.Attr {
					if compact() {
						return s.Margin(12, 0, 8, 0)
					}
					return s.Margin(18, 0, 8, 0)
				}),
			).Children(func() {
				ui.Text("场地").Style(s.FontSize(16), s.FontWeight(s.Bold), s.TextColor(s.Hex("#202d41")))
				ui.CheckboxBase(draftShuffle).Key("shuffle-checkbox").Label("每局随机场地").Style(
					s.Gap(7),
					s.Align(s.Center),
					s.Cursor(s.CursorPointer),
				).OnChange(func() {
					mygo.Haptics.Selection()
				}).Children(func() {
					ui.Box().Style(
						s.Width(18),
						s.Height(18),
						s.Radius(5),
						s.BorderWidth(2),
						s.Align(s.Center),
						s.Justify(s.Center),
						s.Dynamic(func() s.Attr {
							if draftShuffle.Get() {
								return s.Of(s.BorderColor(s.Hex("#22334c")), s.Background(s.Hex("#22334c")))
							}
							return s.Of(s.BorderColor(s.Hex("#8b8372")), s.Background(s.Hex("#fff9e9")))
						}),
					).Children(func() {
						ui.Show(draftShuffle, func() {
							renderCheckMarkIcon(app.assets, 13, s.RGB(255, 255, 255))
						})
					})
					ui.Text("每局随机场地").Style(s.FontSize(14), s.TextColor(s.Hex("#445062")))
				})
			})

			// Surface cards.
			ui.Row().Style(s.Width(s.Fill), s.Gap(9)).Children(func() {
				for _, spec := range SurfaceSpecs {
					spec := spec
					selected := func() bool { return draftSurface.Get() == spec.Key }
					fallback := s.Hex("#e7b782")
					switch spec.Key {
					case SurfaceIce:
						fallback = s.Hex("#a1cfe6")
					case SurfaceFelt:
						fallback = s.Hex("#136a53")
					}
					ui.ButtonBase().Key("surface-"+string(spec.Key)).Label(spec.Name).Checked(selected).Style(
						s.Grow(1),
						s.Basis(0),
						s.Direction(s.Vertical),
						s.Align(s.Center),
						s.Radius(14),
						s.BorderWidth(2),
						s.Padding(6, 5, 9, 5),
						s.Gap(3),
						s.Cursor(s.CursorPointer),
						s.Pressed(s.Opacity(0.85)),
						s.Dynamic(func() s.Attr {
							if selected() {
								return s.Of(s.BorderColor(s.Hex("#25364e")), s.Background(s.Hex("#ffe6a1")))
							}
							return s.Of(s.BorderColor(s.Transparent), s.Background(s.Hex("#efe7d5")))
						}),
					).OnClick(func() {
						mygo.Haptics.Selection()
						draftSurface.Set(spec.Key)
						draftShuffle.Set(false)
					}).Children(func() {
						ui.Box().Style(
							s.Width(s.Fill),
							s.Height(func() s.Length {
								if compact() {
									return s.Px(30)
								}
								return s.Px(36)
							}),
							s.Radius(8),
							s.Overflow(s.Clip),
							s.Margin(0, 0, 3, 0),
							s.Background(fallback),
						).Children(func() {
							ui.Image(app.assets.SurfaceTexture(spec.Key)).Fit(ui.Cover).Style(s.Width(s.Fill), s.Height(s.Fill))
						})
						ui.Text(spec.Name).Style(s.FontSize(15), s.FontWeight(s.Bold), s.TextColor(s.Hex("#202d41")))
						ui.Text(spec.Feel).Style(s.FontSize(12.5), s.FontWeight(s.Medium), s.TextColor(s.Hex("#495465")))
					})
				}
			})

			// Model section header.
			ui.Row().Style(
				s.Width(s.Fill),
				s.Align(s.Center),
				s.Justify(s.SpaceBetween),
				s.Dynamic(func() s.Attr {
					if compact() {
						return s.Margin(14, 0, 8, 0)
					}
					return s.Margin(18, 0, 8, 0)
				}),
			).Children(func() {
				ui.Text("车型").Style(s.FontSize(16), s.FontWeight(s.Bold), s.TextColor(s.Hex("#202d41")))
				ui.Text(func() string {
					meters := ComputeTuning(draftSurface.Get(), draftModel.Get()).Range
					return fmt.Sprintf("拉满一次约跑 %.1f 米", meters)
				}).Style(s.FontSize(14), s.TextColor(s.Hex("#445062")))
			})

			// Model cards.
			ui.Row().Style(s.Width(s.Fill), s.Gap(9)).Children(func() {
				for _, spec := range ModelSpecs {
					spec := spec
					selected := func() bool { return draftModel.Get() == spec.Key }
					ui.ButtonBase().Key("model-"+string(spec.Key)).Label(spec.Name).Checked(selected).Style(
						s.Grow(1),
						s.Basis(0),
						s.Direction(s.Vertical),
						s.Align(s.Center),
						s.Radius(14),
						s.BorderWidth(2),
						s.Padding(6, 5, 9, 5),
						s.Gap(3),
						s.Cursor(s.CursorPointer),
						s.Pressed(s.Opacity(0.85)),
						s.Dynamic(func() s.Attr {
							if selected() {
								return s.Of(s.BorderColor(s.Hex("#25364e")), s.Background(s.Hex("#ffe6a1")))
							}
							return s.Of(s.BorderColor(s.Transparent), s.Background(s.Hex("#efe7d5")))
						}),
					).OnClick(func() {
						mygo.Haptics.Selection()
						draftModel.Set(spec.Key)
					}).Children(func() {
						var preview ui.Element
						preview = ui.Box().IgnoreInput(true).Ref(&preview).Style(
							s.Width(s.Fill),
							s.Height(func() s.Length {
								if compact() {
									return s.Px(82)
								}
								return s.Px(98)
							}),
							s.Margin(2, 0),
						).Draw(func(p *ui.Painter, r ui.Rect) {
							sp := app.assets.Livery(spec.Key, draftPaint.Peek(), draftNumber.Peek())
							if sp == nil || sp.Bitmap == nil {
								return
							}
							carH := r.H * 0.96
							carW := carH * (18.0 / 31.0)
							dst := ui.Rect{
								X: r.X + (r.W-carW)/2,
								Y: r.Y + (r.H-carH)/2,
								W: carW,
								H: carH,
							}
							cx, cy := dst.X+dst.W/2, dst.Y+dst.H/2
							p.Transform(ui.Rotation(16).Around(cx, cy), func() {
								if sp.Shadow != nil {
									bw, bh := sp.Bitmap.Size()
									sw, sh := sp.Shadow.Size()
									if bw > 0 && bh > 0 {
										padX := float32(sw-bw) / (2 * float32(bw)) * carW
										padY := float32(sh-bh) / (2 * float32(bh)) * carH
										p.ImageRegion(sp.Shadow, ui.Rect{W: float32(sw), H: float32(sh)}, ui.Rect{
											X: dst.X - padX + 2,
											Y: dst.Y - padY + 3,
											W: dst.W + padX*2,
											H: dst.H + padY*2,
										}, ui.ImageOptions{Tint: s.RGBA(255, 255, 255, 0.55)})
									}
								}
								p.Image(sp.Bitmap, dst, ui.Contain)
							})
						})
						ui.Effect(func() {
							draftPaint.Get()
							draftNumber.Get()
							preview.Repaint()
						})
						ui.Text(spec.Name).Style(s.FontSize(15), s.FontWeight(s.Bold), s.TextColor(s.Hex("#202d41")))
						ui.Text(spec.Feel).Style(s.FontSize(12.5), s.FontWeight(s.Medium), s.TextColor(s.Hex("#495465")))
					})
				}
			})

			// Paint swatches + car number row.
			ui.Row().Style(
				s.Width(s.Fill),
				s.Align(s.End),
				s.Justify(s.SpaceBetween),
				s.Dynamic(func() s.Attr {
					if compact() {
						return s.Of(s.Gap(10), s.Margin(14, 0, 8, 0))
					}
					return s.Of(s.Gap(16), s.Margin(18, 0, 8, 0))
				}),
			).Children(func() {
				ui.Column().Style(s.Grow(1), s.MinWidth(0)).Children(func() {
					ui.Text("车漆").Style(s.FontSize(16), s.FontWeight(s.Bold), s.TextColor(s.Hex("#202d41")))
					ui.Row().Style(
						s.Width(s.Fill),
						s.Height(40),
						s.Margin(7, 0, 0, 0),
						s.Align(s.Center),
						s.Justify(s.SpaceBetween),
						s.Gap(3),
					).Children(func() {
						for _, spec := range PaintSpecs {
							spec := spec
							selected := func() bool { return draftPaint.Get() == spec.Name }
							swatchCol := PaintSwatchColor(spec.Name)
							ui.ButtonBase().Key("paint-"+string(spec.Name)).Label(string(spec.Name)).Checked(selected).Style(
								s.Radius(999),
								s.Align(s.Center),
								s.Justify(s.Center),
								s.Cursor(s.CursorPointer),
								s.Pressed(s.Scale(0.92)),
								s.Dynamic(func() s.Attr {
									sz := swatchSize()
									ring := s.BorderColor(s.Transparent)
									if selected() {
										ring = s.BorderColor(s.Hex("#22334c"))
									}
									return s.Of(
										s.Width(sz+4),
										s.Height(sz+4),
										s.BorderWidth(2),
										ring,
										s.Padding(2),
									)
								}),
							).OnClick(func() {
								mygo.Haptics.Selection()
								draftPaint.Set(spec.Name)
							}).Children(func() {
								ui.Box().IgnoreInput(true).Style(
									s.Width(s.Fill),
									s.Height(s.Fill),
									s.Radius(999),
									s.Background(swatchCol),
									s.Shadow(s.BoxShadow{Y: -4, Blur: 2, Color: s.Hex("#361a343d"), Inset: true}),
								)
							})
						}
					})
				})

				ui.Column().Style(s.Align(s.Start), s.NoShrink(true)).Children(func() {
					ui.Text("车号").Style(s.FontSize(16), s.FontWeight(s.Bold), s.TextColor(s.Hex("#202d41")))
					var numInput *ui.TextInputElement
					numInput = ui.TextInput(draftNumber).
						MaxLength(2).
						InputMethod(false).
						Keyboard(ui.KeyboardNumber).
						ReturnKey(ui.ReturnDone).
						OnChange(func() {
							raw := draftNumber.Peek()
							clean := SanitizeCarNumber(raw)
							if clean != raw {
								draftNumber.Set(clean)
							}
						}).
						OnSubmit(save)
					numInput.Key("car-number-input").Label("车号").OnFocus(func(in bool) {
						if in {
							n := len([]rune(draftNumber.Peek()))
							numInput.SetTextSelection(0, n)
						}
					}).Style(
						s.Margin(7, 0, 0, 0),
						s.Height(40),
						s.Radius(11),
						s.BorderWidth(2),
						s.BorderColor(s.Hex("#c8bea9")),
						s.Background(s.RGB(255, 255, 255)),
						s.TextColor(s.Hex("#1e2d42")),
						s.FontSize(22),
						s.FontWeight(s.Black),
						s.Italic(true),
						s.TextAlign(s.Center),
						s.Padding(0, 4),
						s.Focused(s.BorderColor(s.Hex("#22334c"))),
						s.Width(func() s.Length {
							if compact() {
								return s.Px(56)
							}
							return s.Px(66)
						}),
					)
				})
			})
		})

		// Save CTA.
		ui.ButtonBase().Key("save-garage").Label("上赛道").
			Disabled(func() bool { return SanitizeCarNumber(draftNumber.Get()) == "" }).
			Style(
				navyPillButton,
				s.Width(s.Fill),
				s.Shadow(s.BoxShadow{Y: 3, Color: s.Hex("#121b29")}),
				s.Pressed(s.Y(2), s.Shadow(s.BoxShadow{Y: 1, Color: s.Hex("#121b29")})),
				s.Dynamic(func() s.Attr {
					if compact() {
						return s.Of(s.Margin(12, 0, 0, 0), s.Height(44))
					}
					return s.Of(s.Margin(18, 0, 0, 0), s.Height(48))
				}),
			).OnClick(save).Children(func() {
			ui.Text("上赛道").Style(s.FontSize(17), s.FontWeight(s.Bold), s.TextColor(s.RGB(255, 255, 255)))
		})
	})
}

func renderHelpDialog(app *JustOverApp) {
	ui.DialogBase(app.helpOpen, func(backdrop, panel ui.Element) {
		c := ui.Current()
		winSize := c.Size()
		safeArea := c.SafeArea()
		compact := func() bool { return winSize.Get().Height < 560 }
		showKeyboardHint := !app.isMobile

		closeHelp := func() {
			app.helpOpen.Set(false)
			app.focusStage()
		}

		backdrop.Style(
			dialogBackdropStyle,
			s.Dynamic(func() s.Attr {
				in := safeArea.Get()
				return s.Padding(in.Top+16, in.Right+16, in.Bottom+16, in.Left+16)
			}),
		)
		panel.Label("怎么玩？").Key("help-dialog").Style(
			dialogCardBase,
			s.Width(400),
			s.MaxWidth(s.Fill),
			s.MaxHeight(s.Fill),
			s.Direction(s.Vertical),
			s.Dynamic(func() s.Attr {
				if compact() {
					return s.Of(s.Padding(18), s.Gap(10))
				}
				return s.Of(s.Padding(28), s.Gap(14))
			}),
		)

		ui.Text("怎么玩？").Style(
			s.FontSize(22),
			s.FontWeight(800),
			s.TextColor(s.Hex("#202d41")),
			s.TextAlign(s.Center),
		)

		bodyStyle := s.Of(s.FontSize(15), s.LineHeight(1.6), s.TextColor(s.Hex("#202d41")))
		accentRun := s.Of(s.FontWeight(s.Bold), s.TextColor(s.Hex("#bb2e23")))

		ui.ScrollView().KeyboardDismiss().Style(s.Shrink(1), s.Width(s.Fill)).Children(func() {
			ui.Column().Style(s.Dynamic(func() s.Attr {
				if compact() {
					return s.Gap(10)
				}
				return s.Gap(14)
			})).Children(func() {
				ui.RichText(func() {
					ui.Text("按住小车往下拉，左右调整方向。")
					ui.Text("松手立即发车。").Style(accentRun)
				}).Style(bodyStyle)

				ui.RichText(func() {
					ui.Text("想多拉几次，就一直按着。")
					ui.Text("往上推会锁住车轮").Style(accentRun)
					ui.Text("，保留刚才的蓄力。推回一段就能再拉。")
				}).Style(bodyStyle)

				ui.Text("车尾完全越过红线才算成功，越近越好。直行时最多能越线 12 厘米。前轮越过桌沿或车轮冲出侧边虚线，本局无成绩。").Style(bodyStyle)

				ui.Text("车库里可以选场地和车型。每种搭配单独记录最佳成绩，车漆和车号不影响手感。").Style(bodyStyle)

				if showKeyboardHint {
					ui.Text("按住空格蓄力，按住 ↑ 推回，← → 瞄准。松开空格发车，Esc 取消。").Style(
						s.FontSize(13.5),
						s.LineHeight(1.55),
						s.TextColor(s.Hex("#575661")),
					)
				}
			})
		})

		ui.Row().Style(s.Width(s.Fill), s.Justify(s.Center), s.Margin(4, 0, 0, 0)).Children(func() {
			ui.ButtonBase().Key("close-help").Label("知道了").AutoFocus().Style(
				navyPillButton,
				s.Height(46),
				s.Padding(0, 40),
			).OnClick(closeHelp).Children(func() {
				ui.Text("知道了").Style(s.FontSize(17), s.FontWeight(s.Bold), s.TextColor(s.RGB(255, 255, 255)))
			})
		})
	})
}
