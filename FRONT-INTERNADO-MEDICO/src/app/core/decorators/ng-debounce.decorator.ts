import * as _ from 'lodash';

export function ngDebounce( milliseconds : number = 0, options = {} ) {
    return function ( target : any, propertyKey : string, descriptor : PropertyDescriptor ) {
        const map = new WeakMap();
        const originalMethod = descriptor.value;
        descriptor.value = function(...params: any[]) {
            let debounced = map.get(this);
            if (!debounced) {
                debounced = _.debounce(originalMethod, milliseconds, options).bind(this);
                map.set(this, debounced);
            }
            debounced(...params);
        };
        return descriptor;
    }
}
