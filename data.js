export const sounds = [
  { id: "cow", name: "Cow", emoji: "🐮", category: "animals", sound: "Mooo!", color: "peach" },
  { id: "dog", name: "Dog", emoji: "🐶", category: "animals", sound: "Woof woof!", color: "yellow" },
  { id: "cat", name: "Cat", emoji: "🐱", category: "animals", sound: "Meow!", color: "lavender" },
  { id: "sheep", name: "Sheep", emoji: "🐑", category: "animals", sound: "Baa baa!", color: "mint" },
  { id: "pig", name: "Pig", emoji: "🐷", category: "animals", sound: "Oink oink!", color: "pink" },
  { id: "frog", name: "Frog", emoji: "🐸", category: "animals", sound: "Ribbit!", color: "green" },
  { id: "rooster", name: "Rooster", emoji: "🐓", category: "animals", sound: "Cock a doodle doo!", color: "yellow" },
  { id: "hen", name: "Hen", emoji: "🐔", category: "animals", sound: "Cluck cluck!", color: "peach" },
  { id: "duck", name: "Duck", emoji: "🦆", category: "animals", sound: "Quack quack!", color: "blue" },
  { id: "horse", name: "Horse", emoji: "🐴", category: "animals", sound: "Neigh!", color: "yellow" },
  { id: "lion", name: "Lion", emoji: "🦁", category: "animals", sound: "Rooaaar!", color: "peach" },
  { id: "elephant", name: "Elephant", emoji: "🐘", category: "animals", sound: "Pawoooo!", color: "lavender" },
  { id: "donkey", name: "Donkey", emoji: "🫏", category: "animals", sound: "Hee haw!", color: "mint" },
  { id: "owl", name: "Owl", emoji: "🦉", category: "animals", sound: "Hoot hoot!", color: "yellow" },
  { id: "bird", name: "Bird", emoji: "🐦", category: "animals", sound: "Tweet tweet!", color: "blue" },
  { id: "crow", name: "Crow", emoji: "🐦‍⬛", category: "animals", sound: "Caw caw!", color: "lavender" },
  { id: "bee", name: "Bee", emoji: "🐝", category: "animals", sound: "Buzzz!", color: "yellow" },
  { id: "cricket", name: "Cricket", emoji: "🦗", category: "animals", sound: "Chirp chirp!", color: "green" },
  { id: "goat", name: "Goat", emoji: "🐐", category: "animals", sound: "Baa aa!", color: "peach" },
  { id: "monkey", name: "Monkey", emoji: "🐒", category: "animals", sound: "Ooh ooh ah ah!", color: "yellow" },
  { id: "goose", name: "Goose", emoji: "🪿", category: "animals", sound: "Honk honk!", color: "blue" },
  { id: "turkey", name: "Turkey", emoji: "🦃", category: "animals", sound: "Gobble gobble!", color: "pink" },
  { id: "parrot", name: "Parrot", emoji: "🦜", category: "animals", sound: "Squawk squawk!", color: "green" },
  { id: "wolf", name: "Wolf", emoji: "🐺", category: "animals", sound: "Awooo!", color: "lavender" },
  { id: "car", name: "Car", emoji: "🚗", category: "transport", sound: "Beep beep!", color: "blue" },
  { id: "train", name: "Train", emoji: "🚂", category: "transport", sound: "Chugga chugga!", color: "mint" },
  { id: "plane", name: "Aeroplane", emoji: "✈️", category: "transport", sound: "Whooosh!", color: "lavender" },
  { id: "helicopter", name: "Helicopter", emoji: "🚁", category: "transport", sound: "Whup whup!", color: "yellow" },
  { id: "emergency", name: "Emergency vehicle", emoji: "🚑", category: "transport", sound: "Nee naw!", color: "pink" },
  { id: "bicycle", name: "Bicycle", emoji: "🚲", category: "transport", sound: "Ring ring!", color: "green" },
  { id: "motorbike", name: "Motorbike", emoji: "🏍️", category: "transport", sound: "Vroom vroom!", color: "peach" },
  { id: "truck", name: "Truck", emoji: "🚛", category: "transport", sound: "Rumble rumble!", color: "mint" },
  { id: "bus", name: "Bus", emoji: "🚌", category: "transport", sound: "Ding ding!", color: "yellow" },
  { id: "ship", name: "Ship", emoji: "🚢", category: "transport", sound: "Tooooot!", color: "blue" },
];

export function narrationText(item) {
  const name = item.name.toLowerCase();
  return `It's ${/^[aeiou]/.test(name) ? "an" : "a"} ${name}!`;
}

export function questionText(item) {
  return item.category === "animals" ? "What animal makes this sound?" : "What vehicle makes this sound?";
}
