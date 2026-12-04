import legacy from './legacy-catalog.json'
import imported from './vk-catalog.json'

export type Product = {
  id: string
  name: string
  category: string
  price: number | null
  image?: string
  assortment?: boolean
  sourceUrl?: string
  description: string
  specs: { label: string; value: string }[]
  featured?: boolean
}

export const catalogSourceUrl = 'https://m.vk.ru/magazinstroyuniversal'
const highlights = new Set(['vk-029', 'vk-040'])
export const products: Product[] = [
  ...legacy.map(product => ({ ...product, sourceUrl: product.id === 'bram-aups-130' ? catalogSourceUrl : undefined })),
  ...imported.products.map(product => ({
    ...product, sourceUrl: catalogSourceUrl,
    featured: highlights.has(product.id),
  })),
]
export const categories = imported.categories.map(category => ({
  ...category,
  count: products.filter(product => !product.assortment && product.category === category.id).length,
}))
export const categoryById = new Map(categories.map(category => [category.id, category]))
export const productById = new Map(products.map(product => [product.id, product]))

export function isPriced(product: Product | undefined): product is Product & { price: number } {
  return !!product && !product.assortment && product.price !== null
}
