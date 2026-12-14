/*
 * 피코 클래스 (Physical Coding Class) - PiCo Bridge Firmware v1.0
 * Board: Arduino Uno (ATmega328P), Baud: 115200
 *
 * Protocol (newline-terminated ASCII):
 *   PING           -> PONG
 *   M <pin> <O|I|U>-> pinMode(pin, OUTPUT/INPUT/INPUT_PULLUP) -> OK
 *   W <pin> <0|1>  -> pinMode(pin, OUTPUT); digitalWrite(pin, val) -> OK
 *   P <pin> <val>  -> pinMode(pin, OUTPUT); analogWrite(pin, val) -> OK
 *   R <0..5>       -> analogRead(A0 + idx) -> A<idx>:<value>
 *   D <pin>        -> digitalRead(pin) -> D<pin>:<0|1>
 */

String rxLine = "";

void setup() {
  Serial.begin(115200);
  rxLine.reserve(64);
  Serial.println("PICO_BRIDGE_READY");
}

void handleCommand(String cmd) {
  cmd.trim();
  if (cmd.length() == 0) return;

  if (cmd == "PING") {
    Serial.println("PONG");
    return;
  }

  char op = cmd.charAt(0);
  int sp1 = cmd.indexOf(' ');
  if (sp1 < 0) return;

  String rest = cmd.substring(sp1 + 1);
  int sp2 = rest.indexOf(' ');

  if (op == 'R') {
    int idx = rest.toInt();
    if (idx >= 0 && idx <= 5) {
      int val = analogRead(A0 + idx);
      Serial.print("A");
      Serial.print(idx);
      Serial.print(":");
      Serial.println(val);
    }
    return;
  }

  if (op == 'D') {
    int pin = rest.toInt();
    if (pin >= 2 && pin <= 13) {
      int val = digitalRead(pin);
      Serial.print("D");
      Serial.print(pin);
      Serial.print(":");
      Serial.println(val);
    }
    return;
  }

  if (sp2 < 0) return;
  int pin = rest.substring(0, sp2).toInt();
  String arg = rest.substring(sp2 + 1);
  arg.trim();

  if (pin < 2 || pin > 13) return; // Protect D0/D1 USB serial pins

  if (op == 'M') {
    char m = arg.charAt(0);
    if (m == 'O') pinMode(pin, OUTPUT);
    else if (m == 'U') pinMode(pin, INPUT_PULLUP);
    else pinMode(pin, INPUT);
    Serial.println("OK");
  } else if (op == 'W') {
    int val = arg.toInt();
    pinMode(pin, OUTPUT);
    digitalWrite(pin, val ? HIGH : LOW);
    Serial.println("OK");
  } else if (op == 'P') {
    int val = constrain(arg.toInt(), 0, 255);
    pinMode(pin, OUTPUT);
    analogWrite(pin, val);
    Serial.println("OK");
  }
}

void loop() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\n' || c == '\r') {
      if (rxLine.length() > 0) {
        handleCommand(rxLine);
        rxLine = "";
      }
    } else if (rxLine.length() < 60) {
      rxLine += c;
    }
  }
}
