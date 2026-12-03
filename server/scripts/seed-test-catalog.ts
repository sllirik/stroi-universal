import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { categories, products } from '../../src/data/products.ts'

if (process.env.TEST_ORDERS_ENABLED !== 'true') {
  throw new Error('Посев тестового каталога требует TEST_ORDERS_ENABLED=true и отдельную тестовую базу.')
}
const prisma = new PrismaClient()
try {
  await prisma.$transaction(async tx => {
    const categoryIds = new Map<string, string>()
    for (const category of categories) {
      const row = await tx.category.upsert({
        where: { slug: category.id }, update: {},
        create: { slug: category.id, name: category.name },
      })
      categoryIds.set(category.id, row.id)
    }
    for (const product of products) {
      const categoryId = categoryIds.get(product.category)
      if (!categoryId) throw new Error(`Нет категории для ${product.id}`)
      await tx.product.upsert({
        where: { slug: product.id }, update: {},
        create: { slug: product.id, name: product.name, categoryId, price: product.price, isActive: true, stock: 99 },
      })
    }
  })
  console.log('Тестовый каталог готов.')
} finally {
  await prisma.$disconnect()
}
