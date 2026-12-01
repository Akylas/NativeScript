import { StackLayout, Label, Button, EventData } from '@nativescript/core';
import * as button from '@nativescript/core/ui/button';

export class MyControl extends StackLayout {
	constructor() {
		super();

		let counter: number = 0;

		const lbl = new Label();
		const btn = new Button();
		btn.text = 'Tap me!';
		btn.on(button.tapEvent, (args: EventData) => {
			lbl.text = 'Tap ' + counter++;
		});

		this.addChild(lbl);
		this.addChild(btn);

		this.className = 'MyStackLayout';
	}
}
