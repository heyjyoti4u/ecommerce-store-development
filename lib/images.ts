// The bundled photos ship as large PNGs that the database refers to by path.
// Serve the compressed WebP twin of those; anything else (uploads, CDNs) is untouched.
const bundled = /^\/(product-[a-z-]+|product-gifts\/[a-z-]+|atelier-hero)\.png$/

export const optimizedImage = (src: string) => bundled.test(src) ? src.replace(/\.png$/, '.webp') : src

export const unsplash = (id: string, width: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=75`
export const unsplashSet = (id: string, widths: number[]) => widths.map((width) => `${unsplash(id, width)} ${width}w`).join(', ')
