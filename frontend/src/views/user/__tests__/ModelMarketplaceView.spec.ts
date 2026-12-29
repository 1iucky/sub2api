import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ModelMarketplaceView from '../ModelMarketplaceView.vue'
import { listModels, listVendors, type ModelCatalog, type ModelPricingAssociationEntry } from '@/api/models'
import publicChannelMonitorAPI from '@/api/publicChannelMonitor'

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) => {
      if (params) return `${key}:${JSON.stringify(params)}`
      return key
    },
  }),
}))

vi.mock('@/stores', () => ({
  useAppStore: () => ({
    publicSettingsLoaded: true,
    fetchPublicSettings: vi.fn(),
    showError: vi.fn(),
  }),
  useAuthStore: () => ({
    checkAuth: vi.fn(),
  }),
}))

vi.mock('@/composables/useTheme', () => ({
  useTheme: () => ({
    syncThemeFromDocument: vi.fn(),
  }),
}))

vi.mock('@/api/models', () => ({
  listModels: vi.fn(),
  listVendors: vi.fn(),
}))

vi.mock('@/api/publicChannelMonitor', () => ({
  default: {
    list: vi.fn(),
  },
}))

vi.mock('@/components/home/PublicTopNav.vue', () => ({
  default: {
    name: 'PublicTopNav',
    template: '<nav />',
  },
}))

vi.mock('@/components/layout/AppLayout.vue', () => ({
  default: {
    name: 'AppLayout',
    template: '<div data-testid="app-layout"><slot /></div>',
  },
}))

const observerInstances: MockIntersectionObserver[] = []

class MockIntersectionObserver {
  callback: IntersectionObserverCallback
  observe = vi.fn()
  disconnect = vi.fn()
  unobserve = vi.fn()

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    observerInstances.push(this)
  }

  trigger(isIntersecting = true) {
    this.callback([{ isIntersecting } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
  }
}

function makeModel(id: number): ModelCatalog {
  return {
    id,
    model_id: `model-${id}`,
    display_name: `Model ${id}`,
    platform: 'anthropic',
    provider: 'anthropic',
    vendor_id: null,
    vendor: null,
    mode: 'chat',
    description: '',
    tags: [],
    capabilities: {},
    endpoints: [],
    pricing: {},
    metadata: {},
    status: 'active',
    visibility: 'public',
    source: 'manual',
    icon_key: '',
    last_synced_at: null,
    related_pricing: {
      channel_count: 0,
      channels: [],
      entries: [],
      groups: [],
      has_intervals: false,
    },
    related_groups: [],
    created_at: '',
    updated_at: '',
  }
}

function imageEntry(overrides: Partial<ModelPricingAssociationEntry> = {}): ModelPricingAssociationEntry {
  const prices = { input_price: null, output_price: null, cache_write_price: null, cache_read_price: null }
  return {
    ...prices,
    channel_id: 1, channel_name: 'Studio', platform: 'anthropic', models: ['model-1'],
    billing_mode: 'image', image_output_price: null, per_request_price: null,
    groups: [{ id: 1, name: 'Standard', platform: 'anthropic', rate_multiplier: 0.8 }],
    intervals: ['1K', '2K'].map((tier_label, sort_order) => ({
      ...prices, tier_label, sort_order, min_tokens: 0, max_tokens: null, per_request_price: 0.2,
    })),
    ...overrides,
  }
}

async function mountPricing(...entries: ModelPricingAssociationEntry[]) {
  const model = makeModel(1)
  model.related_pricing = {
    channel_count: entries.length,
    channels: entries.map(entry => entry.channel_name),
    entries,
    groups: entries.flatMap(entry => entry.groups),
    has_intervals: entries.some(entry => entry.intervals.length > 0),
  }
  vi.mocked(listModels).mockReset().mockResolvedValue({
    items: [model], total: 1, page: 1, page_size: 20, pages: 1,
  })
  const wrapper = mountView()
  await flushPromises()
  return wrapper
}

function mountView(props?: Record<string, unknown>) {
  return mount(ModelMarketplaceView, {
    props,
    global: {
      stubs: {
        PublicTopNav: true,
        ModelIcon: true,
        Icon: true,
        Select: {
          name: 'Select',
          props: ['modelValue', 'options'],
          emits: ['change', 'update:modelValue'],
          template: '<div class="select-stub"></div>',
        },
        Teleport: true,
        Transition: false,
      },
    },
  })
}

describe('ModelMarketplaceView', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
    observerInstances.length = 0
    vi.mocked(listModels).mockReset()
    vi.mocked(listVendors).mockReset()
    vi.mocked(publicChannelMonitorAPI.list).mockReset()
    vi.mocked(listVendors).mockResolvedValue([])
    vi.mocked(publicChannelMonitorAPI.list).mockResolvedValue({ items: [] } as any)
    vi.mocked(listModels)
      .mockResolvedValueOnce({
        items: Array.from({ length: 20 }, (_, i) => makeModel(i + 1)),
        total: 40,
        page: 1,
        page_size: 20,
        pages: 2,
      })
      .mockResolvedValueOnce({
        items: Array.from({ length: 20 }, (_, i) => makeModel(i + 21)),
        total: 40,
        page: 2,
        page_size: 20,
        pages: 2,
      })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('compares same-priced image tiers per channel and quotes a real group price on the card', async () => {
    const wrapper = await mountPricing(imageEntry(), imageEntry({
      channel_id: 2, channel_name: 'Pro', intervals: [], per_request_price: 0.5,
      groups: [{ id: 2, name: 'Volume', platform: 'anthropic', rate_multiplier: 0.4 }],
    }))
    const card = wrapper.get('article')
    expect(card.text()).toContain('$0.16')
    expect(card.text()).not.toContain('models.inputPrice')
    await card.trigger('click')

    const tables = wrapper.findAll('table')
    expect(tables).toHaveLength(2)
    expect(tables[0].text()).toContain('Standard')
    expect(tables[0].text()).not.toContain('Volume')
    const rows = tables[0].findAll('tbody tr')
    expect(rows).toHaveLength(2)
    for (const [index, label] of ['1K', '2K'].entries()) {
      expect(rows[index].text()).toContain(label)
      expect(rows[index].text()).toContain('$0.20')
      expect(rows[index].text()).toContain('$0.16')
    }
    expect(tables[1].text()).toContain('Volume')
    expect(tables[1].text()).toContain('$0.20')
    expect(wrapper.text()).not.toContain('models.perMillionTokens')
    expect(wrapper.text()).not.toContain('models.contextInput')
  })

  it('uses independent zero rates and group tier overrides without hiding mixed token prices', async () => {
    const wrapper = await mountPricing(imageEntry({
      groups: [
        {
          id: 1, name: 'Free', platform: 'anthropic', rate_multiplier: 0.8,
          request_pricing: { rate_multiplier: 0, per_request_price: 0.2, intervals: [] },
        },
        {
          id: 2, name: 'Custom', platform: 'anthropic', rate_multiplier: 2,
          request_pricing: {
            rate_multiplier: 0.5, per_request_price: null,
            intervals: [{ tier_label: '1K', per_request_price: 0.3 }],
          },
        },
      ],
    }), imageEntry({
      channel_id: 2, channel_name: 'Tokens', billing_mode: 'token',
      input_price: 0.000003, intervals: [], groups: [],
    }))
    const card = wrapper.get('article')
    expect(card.text()).toContain('$0.00')
    expect(card.text()).toContain('$3')
    await card.trigger('click')
    const cells = wrapper.get('table tbody tr').findAll('td')
    expect(cells[0].text()).toBe('$0.20')
    expect(cells[1].text()).toBe('$0.00')
    expect(cells[2].text()).toContain('$0.15')
    expect(cells[2].text()).toContain('$0.30')
    expect(wrapper.text()).toContain('models.perMillionTokens')
    expect(wrapper.text()).not.toContain('models.contextInput')
  })

  it('counts a lower default only when an image resolution still uses it', async () => {
    const entry = imageEntry({ per_request_price: 0.1 })
    const partial = await mountPricing(entry)
    expect(partial.get('article').text()).toContain('$0.08')
    await partial.get('article').trigger('click')
    expect(partial.get('table').text()).toContain('models.defaultTier')
    const full = await mountPricing({
      ...entry,
      intervals: [...entry.intervals, { ...entry.intervals[0], tier_label: '4K', sort_order: 2 }],
    })
    expect(full.get('article').text()).toContain('$0.16')
  })

  it('keeps the flat rate available when a group adds a more expensive resolution', async () => {
    const wrapper = await mountPricing(imageEntry({
      intervals: [], per_request_price: 0.1,
      groups: [{
        id: 1, name: 'Studio', platform: 'anthropic', rate_multiplier: 1,
        request_pricing: {
          rate_multiplier: 0.8, per_request_price: 0.1,
          intervals: [{ tier_label: '4K', per_request_price: 0.4 }],
        },
      }],
    }))
    expect(wrapper.get('article').text()).toContain('$0.08')
    await wrapper.get('article').trigger('click')
    const rows = wrapper.findAll('table tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('models.defaultTier')
    expect(rows[1].text()).toContain('$0.32')
  })

  it('does not quote an unused flat fallback when group sizes cover the whole ladder', async () => {
    const wrapper = await mountPricing(imageEntry({
      intervals: [], per_request_price: 0.01,
      groups: [{
        id: 1, name: 'Studio', platform: 'anthropic', rate_multiplier: 1,
        request_pricing: {
          rate_multiplier: 1, per_request_price: 0.01,
          intervals: ['1K', '2K', '4K'].map(tier_label => ({ tier_label, per_request_price: 0.2 })),
        },
      }],
    }))
    expect(wrapper.get('article').text()).toContain('$0.20')
  })

  it('distinguishes missing channel prices from a free group and falls back to a base when ungrouped', async () => {
    const wrapper = await mountPricing(imageEntry({
      groups: [], intervals: [], per_request_price: 0.025,
    }), imageEntry({
      channel_id: 2, channel_name: 'Other', groups: [], intervals: [],
    }))
    const card = wrapper.get('article')
    expect(card.text()).toContain('models.lowestBasePrice')
    expect(card.text()).toContain('$0.025')
    await card.trigger('click')
    expect(wrapper.findAll('table tbody td').map(cell => cell.text())).toEqual(['$0.025', '-'])
    expect(wrapper.text()).toContain('models.noRelatedGroups')
  })

  it('does not treat a paid per-call model without token prices as free', async () => {
    const wrapper = await mountPricing(imageEntry({
      billing_mode: 'per_request', intervals: [], per_request_price: 0.2,
    }))
    expect(wrapper.find('article').exists()).toBe(true)
    const free = wrapper.findAll('button').find(button => button.text() === 'models.priceBands.free')
    await free?.trigger('click')
    expect(wrapper.find('article').exists()).toBe(false)
    expect(wrapper.text()).toContain('models.empty')
  })

  it('loads the first marketplace page with 20 models', async () => {
    mountView()
    await flushPromises()

    expect(listModels).toHaveBeenCalledWith(
      1,
      20,
      {
        search: '',
        platform: '',
      },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
  })

  it('hides the public top navigation when embedded in the console', async () => {
    const wrapper = mountView({ embedded: true })
    await flushPromises()

    expect(wrapper.find('[data-testid="app-layout"]').exists()).toBe(true)
    expect(wrapper.findComponent({ name: 'PublicTopNav' }).exists()).toBe(false)
  })

  it('shows the initial marketplace loading state before prerequisite requests finish', async () => {
    const vendors = createDeferred<Awaited<ReturnType<typeof listVendors>>>()
    const monitors = createDeferred<any>()
    vi.mocked(listVendors).mockReturnValue(vendors.promise)
    vi.mocked(publicChannelMonitorAPI.list).mockReturnValue(monitors.promise)

    const wrapper = mountView()
    await nextTick()

    expect(wrapper.text()).not.toContain('models.empty')
    expect(wrapper.findAll('.animate-pulse')).toHaveLength(6)

    vendors.resolve([])
    monitors.resolve({ items: [] })
    await flushPromises()

    expect(listModels).toHaveBeenCalled()
  })

  it('appends the next page when the lazy sentinel intersects', async () => {
    mountView()
    await flushPromises()
    await nextTick()
    await flushPromises()
    await nextTick()

    expect(observerInstances.length).toBeGreaterThan(0)

    observerInstances.at(-1)?.trigger(true)
    await flushPromises()

    expect(listModels).toHaveBeenCalledTimes(2)
    expect(listModels).toHaveBeenLastCalledWith(
      2,
      20,
      {
        search: '',
        platform: '',
      },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
  })

  it('reloads from the server when filtering by vendor', async () => {
    vi.mocked(listVendors).mockResolvedValue([
      { id: 42, name: 'Gemini', provider_key: 'gemini', icon_key: '', description: '', sort_order: 0, created_at: '', updated_at: '' },
    ])
    vi.mocked(listModels).mockReset()
    vi.mocked(listModels)
      .mockResolvedValueOnce({
        items: Array.from({ length: 20 }, (_, i) => makeModel(i + 1)),
        total: 40,
        page: 1,
        page_size: 20,
        pages: 2,
      })
      .mockResolvedValueOnce({
        items: [{ ...makeModel(99), model_id: 'gemini-4-hydrogen', display_name: 'Gemini 4 Hydrogen', vendor_id: 42 }],
        total: 1,
        page: 1,
        page_size: 20,
        pages: 1,
      })

    const wrapper = mountView()
    await flushPromises()

    const geminiFilter = wrapper.findAll('button').find(button => button.text().includes('Gemini'))
    await geminiFilter?.trigger('click')
    await flushPromises()

    expect(listModels).toHaveBeenLastCalledWith(
      1,
      20,
      {
        search: '',
        platform: '',
        vendor_ids: [42],
      },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(wrapper.text()).toContain('Gemini 4 Hydrogen')
  })
})
