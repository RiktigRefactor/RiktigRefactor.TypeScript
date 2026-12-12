export function makeSpeaker(word: string) {
    class Speaker {
        volume = 2;
        speak() {
            return /*[*/word.toUpperCase().repeat(this.volume)/*]*/;
        }
    }
    return new Speaker();
}

if (makeSpeaker("hi").speak() !== "HIHI") throw new Error("speak");
