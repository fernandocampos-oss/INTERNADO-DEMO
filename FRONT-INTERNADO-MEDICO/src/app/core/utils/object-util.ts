export class ObjectUtil {

    public static Assign<T>(oType: {new (): T}, oData: T): T {
        return Object.assign(new oType(), oData);
    }

}
