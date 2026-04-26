import { ref } from 'vue'
import axios from 'axios'

const API_BASE = `http://${window.location.hostname}:3000`;

export function useAdmin() {

  // 修改餐點（對齊後端 POST /api/product/update-dish）
  const updateDish = async (dish) => {
    try {
      const token = localStorage.getItem('nya_token')
      const res = await axios.post(`${API_BASE}/api/product/update-dish`, {
        id: dish.id,
        name: dish.name,
        price: dish.price,
        note: dish.note,
        category_id: dish.category_id,
        image_url: dish.image_url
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

  // 刪除餐點（對齊後端 POST /api/product/delete-dish）
  const deleteDish = async (dishId, onSuccess) => {
    if (!confirm('確定要刪除這道料理嗎？ฅ(╥﹏╥)ฅ')) return
    try {
      const token = localStorage.getItem('nya_token')
      const res = await axios.post(`${API_BASE}/api/product/delete-dish`, { id: dishId }, {
        headers: { 'Authorization': `Bearer ${token}` }
      })
      if (res.status === 200) {
        alert('已刪除')
        if (onSuccess) onSuccess() // 刪除成功後重新抓菜單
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
    updateDish,
    deleteDish
  }
}