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

      if (!groups[catName]) {
        groups[catName] = { name: catName, dishes: [], _firstCreatedAt: item.created_at }
      }
      // 記錄這個分類最早的餐點時間
      if (item.created_at < groups[catName]._firstCreatedAt) {
        groups[catName]._firstCreatedAt = item.created_at
      }
      groups[catName].dishes.push(item)
    })

    // 用分類最早的餐點時間排序，順序就不會因新增而跑掉
    menuData.value = Object.values(groups).sort((a, b) =>
      new Date(a._firstCreatedAt) - new Date(b._firstCreatedAt)
    )

    if (menuData.value.length > 0) activeCategory.value = menuData.value[0].name
  } catch (err) {
    console.error('抓取失敗:', err)
  }
}

  const scrollToCategory = (name) => {
    activeCategory.value = name
    const el = document.getElementById(`cat-${name}`)
    if (el) {
      const offset = 110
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