export function debounce(ms: number) {
    return function(target: any, key: any, descriptor: any) {
        const oldFunc = descriptor.value
        const newFunc: any = _debounce(oldFunc,ms)
        descriptor.value = function() {
            return newFunc.apply(this,arguments)
        }
    }
}

function _debounce(fn: any, ms: number) {
    // @ts-ignore
    _debounce.inProgress === undefined ? _debounce.inProgress = false : null
    // @ts-ignore
    if (!_debounce.inProgress) {
        // @ts-ignore
        _debounce.inProgress = true
        fn.apply()
        const timeout = setTimeout(() => {
            // @ts-ignore
            _debounce.inProgress = false
            clearTimeout(timeout)
        }, ms)
    }
}
