import 'server-only'
import { getServerSupabase, hasCatalogConfiguration } from '@/lib/catalog'
import { log } from '@/lib/logger'
import type { LookCampaign } from '@/lib/look'

/** Live "Shop the look" campaigns. The shop works without them, so failures return none. */
export async function getCampaigns(): Promise<LookCampaign[]> {
  if (!hasCatalogConfiguration()) return []
  try {
    const { data, error } = await getServerSupabase().from('look_campaigns')
      .select('id,title,body,image_url,video_url,product_ids,hotspots,collections,after_row,side')
      .eq('active', true).order('created_at', { ascending: false })
    if (error) throw new Error(error.message)
    return (data ?? []).map((row: any) => ({
      id: row.id,
      title: row.title ?? '',
      body: row.body ?? '',
      image: row.image_url ?? '',
      video: row.video_url ?? '',
      productIds: row.product_ids ?? [],
      hotspots: Array.isArray(row.hotspots) ? row.hotspots : [],
      collections: row.collections ?? [],
      afterRow: Number(row.after_row ?? 1),
      side: row.side === 'right' ? 'right' : 'left',
    }))
  } catch (cause) {
    log.warn('campaigns.unavailable', { reason: cause instanceof Error ? cause.message : String(cause) })
    return []
  }
}
