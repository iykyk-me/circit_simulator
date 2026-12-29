from machine import Pin, SoftI2C
import time

# M08. I2C 16x2 LCD 상태 표시판 (SDA=D21, SCL=D22) — 외부 라이브러리 불필요!
i2c = SoftI2C(sda=Pin(21), scl=Pin(22), freq=100000)
devices = i2c.scan()
print("감지된 I2C 주소:", [hex(d) for d in devices])

class SimpleI2CLcd:
    def __init__(self, i2c_bus, addr=0x27):
        self.i2c = i2c_bus
        self.addr = addr
        self.bl = 0x08
        for cmd in (0x33, 0x32, 0x28, 0x0C, 0x06, 0x01):
            self._write_cmd(cmd)
            time.sleep_ms(5)

    def _pulse(self, data):
        self.i2c.writeto(self.addr, bytes([data | 0x04 | self.bl]))
        time.sleep_us(500)
        self.i2c.writeto(self.addr, bytes([(data & ~0x04) | self.bl]))
        time.sleep_us(500)

    def _write_byte(self, val, mode=0):
        self._pulse((val & 0xF0) | mode)
        self._pulse(((val << 4) & 0xF0) | mode)

    def _write_cmd(self, cmd):
        self._write_byte(cmd, 0)

    def clear(self):
        self._write_cmd(0x01)
        time.sleep_ms(2)

    def print_line(self, row, text):
        self._write_cmd(0x80 if row == 0 else 0xC0)
        s = (text + " " * 16)[:16]
        for ch in s:
            self._write_byte(ord(ch), 1)

if not devices:
    print("I2C LCD가 감지되지 않았습니다. SDA(D21), SCL(D22), 5V, GND를 확인하세요.")
else:
    lcd = SimpleI2CLcd(i2c, devices[0])
    lcd.print_line(0, "PICO SMART HOME")
    for sec in range(1, 11):
        lcd.print_line(1, "STATUS OK  {:02d}s".format(sec))
        time.sleep(1)
