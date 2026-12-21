import { ref } from 'vue'
import axios from 'axios'
const API_BASE = `http://${window.location.hostname}:3000`;

// 把 options 的 values 統一轉成 { label, extraPrice } 物件格式
// 相容舊格式（字串）和新格式（物件）
const normalizeOptions = (options) => {
  if (!Array.isArray(options)) return []
  return options.map(group => ({
    ...group,
    values: (group.values || []).map(v =>
      typeof v === 'string'
        ? { label: v, extraPrice: 0 }
        : { label: v.label ?? '', extraPrice: Number(v.extraPrice) || 0 }
    )
  }))
}

export function useMenu() {
  const menuData = ref([])
  const activeCategory = ref('')

  const fetchMenu = async () => {
  try {
    const res = await axios.get(`${API_BASE}/api/product/public-dishes`)
    const list = res.data.data?.list || res.data.list || []
    const groups = {}

    list.forEach(item => {
      item.options = normalizeOptions(item.options)
      const catName = item.categories?.name || item.category || '未分類'
      // 分類的自訂排序值，沒有的話（例如未分類）排到最後
      const catSortOrder = item.categories?.sort_order ?? 999999

      if (!groups[catName]) {
        groups[catName] = { name: catName, dishes: [], sortOrder: catSortOrder }
      }
      // 餐點本身已由後端依 sort_order 排序，這裡直接 push 即可
      groups[catName].dishes.push(item)
    })

    // 依分類的自訂順序排序（拖曳排序後會反映在這裡）
    menuData.value = Object.values(groups).sort((a, b) => a.sortOrder - b.sortOrder)

    if (menuData.value.length > 0) activeCategory.value = menuData.value[0].name
  } catch (err) {
    console.error('抓取失敗:', err)
  }
}

  const scrollToCategory = (name, isAdmin = false) => {
  activeCategory.value = name
  const el = document.getElementById(`cat-${name}`)
  if (el) {
    // 顧客端維持 110，後台多了一排工具列改用 160
    const offset = isAdmin ? 160 : 110
    const elementPosition = el.getBoundingClientRect().top + window.pageYOffset
    window.scrollTo({ top: elementPosition - offset, behavior: 'smooth' })
  }
}

  return {
    menuData,
    activeCategory,
    fetchMenu,
    scrollToCategory
  }
}