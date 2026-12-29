from machine import Pin, PWM
import time

# M02. RGB LED 스마트 무드등 (D25=R, D26=G, D27=B)
pwm_r = PWM(Pin(25), freq=1000)
pwm_g = PWM(Pin(26), freq=1000)
pwm_b = PWM(Pin(27), freq=1000)

def set_color(r, g, b):
    pwm_r.duty(r)
    pwm_g.duty(g)
    pwm_b.duty(b)

print("RGB 무드등 시작! (중지하려면 [중지] 클릭)")
try:
    while True:
        print("따뜻한 노랑")
        set_color(900, 500, 0)
        time.sleep(1)

        print("시원한 하늘색")
        set_color(0, 600, 900)
        time.sleep(1)

        print("은은한 보라색")
        set_color(700, 0, 800)
        time.sleep(1)
finally:
    set_color(0, 0, 0)
