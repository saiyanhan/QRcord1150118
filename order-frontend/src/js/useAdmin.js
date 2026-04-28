import { ref } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`;

export function useAdmin() {

  // 新增餐點表單狀態（含 options）
  const newDish = ref({
    name: '',
    price: '',
    category_id: '',
    note: '',
    image_url: '',
    options: [] // [{ title: '', values: [''] }]
  })
  const categoryList = ref([])
  const isUploading = ref(false)

  // ===== 新增表單的 options 操作 =====

  // 新增一個選項群組
  const addOptionGroup = (targetOptions) => {
    targetOptions.push({ title: '', values: [''] })
  }

  // 刪除一個選項群組
  const removeOptionGroup = (targetOptions, groupIdx) => {
    targetOptions.splice(groupIdx, 1)
  }

  // 在某群組新增一個值
  const addOptionValue = (group) => {
    group.values.push('')
  }

  // 刪除某群組的某個值
  const removeOptionValue = (group, valIdx) => {
    if (group.values.length > 1) {
      group.values.splice(valIdx, 1)
    } else {
      alert('至少保留一個選項值！')
    }
  }

  // 上傳圖片到 Supabase Storage
  const uploadImage = async (file, targetDish = null) => {
    if (!file) return
    isUploading.value = true
    try {
      const token = localStorage.getItem('nya_token')
      const formData = new FormData()
      formData.append('file', file)
      const res = await axios.post(`${API_BASE}/api/product/upload-image`, formData, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'multipart/form-data'
        }
      })
      const url = res.data.data?.image_url
      if (url) {
        if (targetDish) {
          targetDish.image_url = url
        } else {
          newDish.value.image_url = url
        }
      }
    } catch (err) {
      alert('圖片上傳失敗，請再試一次。')
    } finally {
      isUploading.value = false
    }
  }

  // 抓取分類列表
  const fetchCategories = async () => {
    try {
      const token = localStorage.getItem('nya_token')
      const res = await axios.get(`${API_BASE}/api/category/list`, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      categoryList.value = res.data.data || []
    } catch (err) {
      console.error('抓取分類失敗:', err)
    }
  }

  // 新增餐點（含 options）
  const addDish = async (onSuccess) => {
    if (!newDish.value.name || !newDish.value.price || !newDish.value.category_id) {
      alert('請填寫餐點名稱、價格和分類！')
      return
    }
    if (Number(newDish.value.price) <= 0) {
      alert('請輸入正確價格！')
      return
    }
    // 過濾掉空的 title 或 values
    const cleanOptions = newDish.value.options
      .filter(g => g.title.trim() !== '')
      .map(g => ({
        title: g.title.trim(),
        values: g.values.filter(v => v.trim() !== '')
      }))
      .filter(g => g.values.length > 0)

    try {
      const token = localStorage.getItem('nya_token')
      const res = await axios.post(`${API_BASE}/api/product/upload-dish`, {
        name: newDish.value.name,
        price: newDish.value.price,
        category_id: newDish.value.category_id,
        note: newDish.value.note,
        image_url: newDish.value.image_url,
        options: cleanOptions
      }, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      if (res.status === 200) {
        alert('新增成功！喵～')
        newDish.value = { name: '', price: '', category_id: '', note: '', image_url: '', options: [] }
        if (onSuccess) onSuccess()
      }
    } catch (err) {
      if (err.response?.status === 401) {
        alert('登入已過期，請重新登入！')
      } else {
        alert('新增失敗，請檢查連線。')
      }
    }
  }

  // 修改餐點（含 options，保留原有項目）
  const updateDish = async (dish) => {
    // 過濾掉空的 options
    const cleanOptions = (dish.options || [])
      .filter(g => g.title.trim() !== '')
      .map(g => ({
        title: g.title.trim(),
        values: g.values.filter(v => v.trim() !== '')
      }))
      .filter(g => g.values.length > 0)

    try {
      const token = localStorage.getItem('nya_token')
      const res = await axios.post(`${API_BASE}/api/product/update-dish`, {
        id: dish.id,
        name: dish.name,
        price: dish.price,
        note: dish.note,
        category_id: dish.category_id,
        image_url: dish.image_url,
        options: cleanOptions
      }, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      if (res.status === 200) {
        alert('修改成功！喵～')
        return true
      }
    } catch (err) {
      if (err.response?.status === 401) {
        alert('登入已過期，請重新登入！')
      } else {
        alert('修改失敗，請檢查連線。')
      }
      return false
    }
  }

  // 刪除餐點
  const deleteDish = async (dishId, onSuccess) => {
    if (!confirm('確定要刪除這道料理嗎？ฅ(╥﹏╥)ฅ')) return
    try {
      const token = localStorage.getItem('nya_token')
      const res = await axios.post(`${API_BASE}/api/product/delete-dish`, { id: dishId }, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      if (res.status === 200) {
        alert('已刪除')
        if (onSuccess) onSuccess()
        return true
      }
    } catch (err) {
      if (err.response?.status === 401) {
        alert('登入已過期，請重新登入！')
      } else {
        alert('刪除失敗')
      }
      return false
    }
  }

  return {
    newDish,
    categoryList,
    isUploading,
    fetchCategories,
    uploadImage,
    addDish,
    updateDish,
    deleteDish,
    addOptionGroup,
    removeOptionGroup,
    addOptionValue,
    removeOptionValue
  }
}