import { ref } from 'vue'
import axios from 'axios'
const API_BASE = `http://${window.location.hostname}:3000`;
export function useMenu() {
  const menuData = ref([])
  const activeCategory = ref('')

  const fetchMenu = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/product/public-dishes`)
      const list = res.data.data?.list || res.data.list || []
      const groups = {}
      
      list.forEach(item => {
        const catName = item.categories?.name || item.category || '未分類'
        if (!groups[catName]) {
          groups[catName] = { name: catName, dishes: [] }
        }
        groups[catName].dishes.push(item)
      })
      
      menuData.value = Object.values(groups)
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