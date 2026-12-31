package justover

import "embed"

//go:embed public/maple.webp public/ice.webp public/felt.webp public/logo.svg public/notebook.svg public/pencil.svg public/stick.svg public/note.woff
var PublicFS embed.FS

//go:embed src/art/coupe.svg src/art/truck.svg src/art/racer.svg
var ArtFS embed.FS
