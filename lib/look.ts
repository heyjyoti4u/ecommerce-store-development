export type LookCampaign = {
  id: string
  title: string
  body: string
  image: string
  video: string
  productIds: string[]
  hotspots: { productId: string; x: number; y: number }[]
  collections: string[]
  afterRow: number
  side: 'left' | 'right'
}
