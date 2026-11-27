export function memo() {
    return function(target: any, key: any, descriptor: any) {
        const oldFunc = descriptor.value
        const newFunc = memoize(oldFunc)
        descriptor.value = function() {
            // @ts-ignore
            return newFunc.apply(this, arguments)
        }
    }
}

function memoize(fn: any) {
    return () => {
        const args = Array.prototype.slice.call(arguments)
        fn.cache = fn.cache || {};
        // @ts-ignore
        return fn.cache[args] ? fn.cache[args] : (fn.cache[args] = fn.apply(this,args))
    }
}
