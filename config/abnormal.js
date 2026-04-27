const result = require('./handle.js')

const abnormal = async(ctx,next)=>{
    try{
        await next()
    }catch(err){
        console.log(err)
        const isresult = err instanceof result
        if(isresult){
            //已知錯誤
            ctx.body = {
                msg:err.msg
            }
            ctx.status = err.code
        }else{
            //未知錯誤
            ctx.body = {
                msg:'發生錯誤'
            }
            ctx.status = 500

        }
    }
}

module.exports = abnormal