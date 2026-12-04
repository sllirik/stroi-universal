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

const legacy: Product[] = [
  {
    id: 'bram-aups-130',
    name: 'Насосная станция BRAM AUPS 130',
    category: 'water',
    price: 5485,
    description: 'Насосная станция для водоснабжения дома, дачи и полива участка. Характеристики приведены по материалам предоставленного скриншота сообщества; перед публикацией их необходимо сверить с паспортом производителя.',
    featured: true,
    specs: [
      { label: 'Мощность', value: '0,37 кВт' },
      { label: 'Максимальная производительность', value: '33 л/мин' },
      { label: 'Максимальный напор', value: '30 м' },
      { label: 'Максимальная высота всасывания', value: '5 м' },
      { label: 'Присоединительный размер', value: '1 дюйм × 1 дюйм' },
      { label: 'Электрическая сеть', value: '~230 В, 50 Гц' },
      { label: 'Степень защиты', value: 'IPX4' },
      { label: 'Класс изоляции', value: 'B' },
    ],
  },
  {
    id: 'eurocube-1000',
    name: 'Еврокуб 1000 л',
    category: 'tanks',
    price: 10500,
    description: 'Ёмкость для хранения и транспортировки технических жидкостей. Комплектацию и состояние необходимо уточнить у продавца.',
    specs: [
      { label: 'Объём', value: '1000 л' },
      { label: 'Тип', value: 'IBC-контейнер' },
    ],
  },
  {
    id: 'ladder-perilla',
    name: 'Стремянка стальная',
    category: 'tools',
    price: 2285,
    description: 'Стальная стремянка для бытовых и ремонтных работ. Количество ступеней и допустимую нагрузку нужно подтвердить по конкретной модели.',
    specs: [
      { label: 'Материал', value: 'Сталь' },
      { label: 'Назначение', value: 'Бытовое и ремонтное' },
    ],
  },
]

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
