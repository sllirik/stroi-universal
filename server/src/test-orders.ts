import { Prisma, type PrismaClient } from '@prisma/client'
import { Router } from 'express'

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export function testOrders(prisma: PrismaClient) {
  const router = Router()
  router.post('/', async (request, response) => {
    if (!request.is('application/json')) {
      response.status(415).json({ error: 'Ожидается запрос в формате JSON.' })
      return
    }
    const body = request.body
    const id = text(body?.requestId)
    const name = text(body?.name)
    const phone = text(body?.phone)
    const email = text(body?.email)
    const method = body?.method
    const address = method === 'delivery' ? text(body?.address) : ''
    const comment = text(body?.comment)
    if (!uuidV4.test(id) || name.length < 2 || name.length > 100 ||
      phone.length > 32 || !/^\d{10,15}$/.test(phone.replace(/[+ ()-]/g, '')) ||
      email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      (method !== 'pickup' && method !== 'delivery') ||
      (method === 'delivery' && (address.length < 5 || address.length > 300)) || comment.length > 500) {
      response.status(400).json({ error: 'Проверьте контакты и способ получения.' })
      return
    }
    const items = new Map<string, number>()
    if (!Array.isArray(body?.items) || !body.items.length || body.items.length > 50) {
      response.status(400).json({ error: 'В заказе должно быть от 1 до 50 позиций.' })
      return
    }
    for (const item of body.items) {
      const slug = text(item?.productId)
      const quantity = item?.quantity
      if (!/^[a-z0-9-]{1,100}$/.test(slug) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 || items.has(slug)) {
        response.status(400).json({ error: 'Проверьте количество и состав заказа.' })
        return
      }
      items.set(slug, quantity)
    }
    const receipt = { number: true, total: true } as const
    const existing = await prisma.order.findUnique({ where: { id }, select: receipt })
    if (existing) {
      response.json({ number: existing.number, total: existing.total.toFixed(2) })
      return
    }
    const products = await prisma.product.findMany({
      where: { slug: { in: [...items.keys()] }, isActive: true, category: { isActive: true } },
      select: { id: true, slug: true, name: true, sku: true, price: true, stock: true },
    })
    if (products.length !== items.size || products.some(product => product.stock < items.get(product.slug)!)) {
      response.status(409).json({ error: 'Некоторые позиции недоступны в нужном количестве.' })
      return
    }
    const lines = products.map(product => {
      const quantity = items.get(product.slug)!
      return { productId: product.id, productName: product.name, sku: product.sku,
        unitPrice: product.price, quantity, lineTotal: product.price.mul(quantity) }
    })
    const subtotal = lines.reduce((sum, line) => sum.plus(line.lineTotal), new Prisma.Decimal(0))
    try {
      const order = await prisma.order.create({
        data: {
          id, customerName: name, customerEmail: email || null, customerPhone: phone,
          deliveryMethod: method, deliveryAddress: address || null, customerComment: comment || null,
          subtotal, total: subtotal, items: { create: lines },
        },
        select: receipt,
      })
      response.status(201).json({ number: order.number, total: order.total.toFixed(2) })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const previous = await prisma.order.findUnique({ where: { id }, select: receipt })
        if (previous) {
          response.json({ number: previous.number, total: previous.total.toFixed(2) })
          return
        }
      }
      throw error
    }
  })
  return router
}
