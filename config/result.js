//前端返回響應
class result {
    constructor(ctx, msg = 'SUCCESS', code = 200, data = null, extra = null) {
        this.ctx = ctx
        this.msg = msg
        this.code = code
        this.data = data
        this.extra = extra
    }

    // 統一返回 json 格式
    answer() {
        this.ctx.body = {
            msg: this.msg,
            data: this.data,
            extra: this.extra // 額外數據
        }
    }
}

module.exports = result