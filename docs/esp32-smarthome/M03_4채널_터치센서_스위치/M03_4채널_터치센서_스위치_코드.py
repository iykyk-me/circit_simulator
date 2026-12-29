from machine import Pin, PWM
import time

# M03. 4채널 터치센서(D17, D5, D18, D19) + RGB LED(D25, D26, D27)
t1 = Pin(17, Pin.IN)
t2 = Pin(5, Pin.IN)
t3 = Pin(18, Pin.IN)
t4 = Pin(19, Pin.IN)

pwm_r = PWM(Pin(25), freq=1000)
pwm_g = PWM(Pin(26), freq=1000)
pwm_b = PWM(Pin(27), freq=1000)

def set_color(r, g, b):
    pwm_r.duty(r)
    pwm_g.duty(g)
    pwm_b.duty(b)

print("터치 패드 1~4번을 눌러보세요!")
while True:
    if t1.value() == 1:
        print("CH1 터치 -> 빨간 무드등")
        set_color(900, 0, 0)
    elif t2.value() == 1:
        print("CH2 터치 -> 초록 무드등")
        set_color(0, 900, 0)
    elif t3.value() == 1:
        print("CH3 터치 -> 파란 무드등")
        set_color(0, 0, 900)
    elif t4.value() == 1:
        print("CH4 터치 -> 조명 OFF")
        set_color(0, 0, 0)
    time.sleep(0.1)
