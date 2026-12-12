export function makeSpeaker(word: string) {
    class Speaker {
        volume = 2;
        speak() {
            return Speaker.#shout(this, word);
        }

        static #shout(self: Speaker, word: string): string {
            return word.toUpperCase().repeat(self.volume);
        }
    }
    return new Speaker();
}

if (makeSpeaker("hi").speak() !== "HIHI") throw new Error("speak");
