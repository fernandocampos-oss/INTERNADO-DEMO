import * as Stomp from 'stompjs';
import * as SockJS from 'sockjs-client';

import { environment } from 'src/environments/environment';
import {NotifyTicketUpdate} from "@core/models/websocket/notify-ticket-update.model";
import {Subject} from "rxjs";
import {Injectable, OnDestroy} from "@angular/core";
import {WebSocketConfig} from "@core/configs/web-socket-config";
import {NotifyTicketPrint} from "@core/models/websocket/notify-ticket-print.model";

//======================================================

const URL_BASE = `${environment.apiUrl}`;
const WEB_SOCKET_ENDPOINT = `${URL_BASE}/ga-endpoint`;

//======================================================

@Injectable({ providedIn: 'root' })
export class TvWebsocket {

    private _channel: string = '';
    private _subscribe: boolean = true;

    topic: string = `/topic/on-ticket-updated`;
    stompClient: any;

    public onMessageReceived$ = new Subject<any>();
    public onConnectSuccess$ = new Subject<any>();
    public onConnectError$ = new Subject<any>();

    constructor() { }

    connect(channel: string, subscribe: boolean) {
        console.log("--connect");

        this._channel = channel;
        this._subscribe = subscribe;

        let ws = new SockJS(WEB_SOCKET_ENDPOINT);
        this.stompClient = Stomp.over(ws);

        const _this = this;
        _this.stompClient.connect({}, function (frame: any) {
            if (_this.onConnectSuccess$)
                _this.onConnectSuccess$.next(frame);

            if (subscribe) {
                _this.stompClient.subscribe(`${_this.topic}/${channel}`, function (response:any) {
                    _this.onMessageReceived(response);
                });
            }
            //_this.stompClient.reconnect_delay = 2000;
        }, (error: any) => {
            _this.errorCallBack(error);
        });
    };

    disconnect() {
        console.log("--disconnect");

        if (this.stompClient !== null) {
            this.stompClient.disconnect();
        }
    }

    reconnect() {
        console.log('--reconnect');

        setTimeout(() => {
            console.log('Reconnecting...');
            this.connect(this._channel, this._subscribe);
        }, WebSocketConfig.RECONNECT_TIME);
    }

    errorCallBack(error: any) {
        console.log("--errorCallBack", error)

        if (this.onConnectError$)
            this.onConnectError$.next(error);

        this.reconnect();
    }

    notifyTicketUpdate(input: NotifyTicketUpdate) {
        console.log("--notifyTicketUpdate");
        this.stompClient.send("/app/ticket/notify-update", {}, JSON.stringify(input));
    }

    notifyTicketPrint(input: NotifyTicketPrint) {
        console.log("--notifyTicketPrint");
        this.stompClient.send("/app/ticket/notify-print", {}, JSON.stringify(input));
    }

    onMessageReceived(message: any) {
        console.log("--onMessageReceived", message);
        this.onMessageReceived$.next(message?.body);

        // this.appComponent.handleMessage(JSON.stringify(message.body));
    }
}
