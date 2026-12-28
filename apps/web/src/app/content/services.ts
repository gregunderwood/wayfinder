export interface Service {
  name: string;
  meaning: string;
  example: string;
}

export const SERVICES: Service[] = [
  {
    name: 'Custom Software',
    meaning: 'Apps and websites that fit the way you already work.',
    example:
      'I can build a booking page for your hall or shop, so people can ask for a date without phoning around.',
  },
  {
    name: 'IT Infrastructure',
    meaning: 'The computers, network and backups everything else runs on.',
    example:
      'I can get the Wi-Fi reaching your back office, or set up backups so a dead laptop doesn’t take your records with it.',
  },
  {
    name: 'IoT Integration',
    meaning: 'Sensors and switches that connect real things to your phone.',
    example:
      'I can set up a greenhouse or pump shed so you can check the temperature from the house, or start a fan when it gets too warm.',
  },
  {
    name: 'AI & Automation',
    meaning: 'Letting software take care of the repetitive jobs.',
    example:
      'I can gather the orders that arrive by email into one tidy list, or draft routine replies for you to check before they go out.',
  },
];
