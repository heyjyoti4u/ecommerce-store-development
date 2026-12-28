import StoreHeader from '@/components/store-header'
import { ProductGridSkeleton } from '@/components/skeleton'

export default function SaleLoading() {
  return <><StoreHeader /><main className="store-page sale-page"><ProductGridSkeleton /></main></>
}
