/**
 * Takes over a page's file choosers and JS dialogs while presenter code runs, so they don't stop a `run-code` call
 * midway. playwright-cli listens for both on every page and turns each into a "modal state": `run-code` returns
 * early, while the code keeps running in the background, and every later command fails until `upload` or `dialog-*`
 * clears it. While the guard is on, those listeners are put aside and the guard's own handle choosers and dialogs:
 * nothing reaches the CLI, and one that the code didn't expect fails the code with a clear error instead.
 */

import type { Dialog, FileChooser, Page } from 'playwright-core';
import { dialogExample } from './dialogs/index.js';

type Listener = (...args: unknown[]) => void;
type ModalEvent = 'filechooser' | 'dialog';

/** The client page's EventEmitter methods that the `Page` type doesn't declare. */
type Emitter = {
  rawListeners(event: ModalEvent): Listener[];
  listenerCount(event: ModalEvent): number;
  on(event: ModalEvent, listener: Listener): void;
  off(event: ModalEvent, listener: Listener): void;
};

const EVENTS: ModalEvent[] = ['filechooser', 'dialog'];

export class DialogGuard {
  readonly #emitter: Emitter;
  readonly #page: Page;
  #depth = 0;
  #saved: [ModalEvent, Listener][] = [];
  #error: Error | undefined;
  readonly #own: Record<ModalEvent, Listener> = {
    filechooser: (chooser) => this.#onFileChooser(chooser as FileChooser),
    dialog: (dialog) => this.#onDialog(dialog as Dialog),
  };

  constructor(page: Page) {
    this.#emitter = page as unknown as Emitter;
    this.#page = page;
  }

  /** Turns the guard on; calls nest, and only the outermost `exit()` turns it off. */
  enter(): void {
    if (this.#depth++) return;
    for (const event of EVENTS) {
      // Ours goes on first: removing the last listener would make Playwright stop intercepting choosers.
      this.#emitter.on(event, this.#own[event]);
      for (const listener of this.#emitter.rawListeners(event)) {
        if (listener === this.#own[event]) continue;
        this.#saved.push([event, listener]);
        this.#emitter.off(event, listener);
      }
    }
  }

  /** Turns the guard off after the outermost `enter()`, giving the CLI its listeners back. */
  exit(): void {
    if (!this.#depth || --this.#depth) return;
    for (const [event, listener] of this.#saved) this.#emitter.on(event, listener);
    this.#saved = [];
    for (const event of EVENTS) this.#emitter.off(event, this.#own[event]);
  }

  /** Throws the error of a file chooser or dialog that opened while nothing in the code was waiting for it. */
  throwIfUnexpected(): void {
    const error = this.#error;
    this.#error = undefined;
    if (error) throw error;
  }

  /**
   * Waits for a chooser or dialog that the last action opened: its event comes just after the action resolves, but
   * before a round trip to the page. Capped, as a page that a dialog blocks doesn't answer.
   */
  async settle(): Promise<void> {
    const roundTrip = this.#page.evaluate(() => 0).catch(() => 0);
    await Promise.race([roundTrip, new Promise((resolve) => setTimeout(resolve, 200))]);
  }

  /** The code handles the event itself when it listens too: a click declaring it, or e.g. `page.once('dialog')`. */
  #handledByCode(event: ModalEvent): boolean {
    return this.#emitter.listenerCount(event) > 1;
  }

  #onFileChooser(_chooser: FileChooser): void {
    if (this.#handledByCode('filechooser')) return;
    this.#error ??= new Error(
      `A file chooser opened. Declare it on the click that opens it: presenter.click(trigger, caption, { dialog: ${dialogExample('upload')} }).`,
    );
  }

  #onDialog(dialog: Dialog): void {
    if (this.#handledByCode('dialog')) return;
    dialog.dismiss().catch(() => {});
    this.#error ??= new Error(
      `An unexpected "${dialog.type()}" dialog opened and was dismissed: ${JSON.stringify(dialog.message())}. If it's ` +
        `expected, declare it on the click that opens it: presenter.click(trigger, caption, { dialog: ${dialogExample(dialog.type(), dialog.message())} }).`,
    );
  }
}
