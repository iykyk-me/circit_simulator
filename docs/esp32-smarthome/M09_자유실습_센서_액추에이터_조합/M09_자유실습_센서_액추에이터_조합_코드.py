from machine import Pin, ADC, PWM
import time

# M09. 자유 실습 템플릿 — 원하는 센서와 출력을 자유롭게 조합해 보세요!
# 핀맵 참고: RGB(25,26,27) | 터치(17,5,18,19) | 조도(36) | 서보(13) | DHT11(14) | 부저(23) | LCD(21,22)

cds = ADC(Pin(36))
cds.atten(ADC.ATTN_11DB)
touch1 = Pin(17, Pin.IN)

pwm_r = PWM(Pin(25), freq=1000)
pwm_g = PWM(Pin(26), freq=1000)
pwm_b = PWM(Pin(27), freq=1000)

def set_color(r, g, b):
    pwm_r.duty(r)
    pwm_g.duty(g)
    pwm_b.duty(b)

print("자유 실습 시작! 조건을 마음대로 바꿔보세요.")
while True:
    light = cds.read()
    t1 = touch1.value()
    print("조도:", light, "| 터치1:", t1)
    if t1 == 1:
        set_color(0, 800, 800)
    elif light < 2000:
        set_color(800, 600, 200)
    else:
        set_color(0, 0, 0)
    time.sleep(0.2)
