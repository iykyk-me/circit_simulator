from machine import Pin, ADC, PWM
import time

# M04. 조도센서(VP/D36) -> 자동 조명(RGB LED D25/26/27)
cds = ADC(Pin(36))
cds.atten(ADC.ATTN_11DB)  # 0 ~ 3.3V 전체 범위 측정

pwm_r = PWM(Pin(25), freq=1000)
pwm_g = PWM(Pin(26), freq=1000)
pwm_b = PWM(Pin(27), freq=1000)

DARK_LIMIT = 2000  # 교실 환경에 맞게 숫자를 조정해 보세요!

def set_color(r, g, b):
    pwm_r.duty(r)
    pwm_g.duty(g)
    pwm_b.duty(b)

print("조도센서 자동 조명 테스트 시작")
while True:
    light = cds.read()
    print("현재 조도 값:", light)
    if light < DARK_LIMIT:
        set_color(900, 750, 500)  # 어두우면 따뜻한 조명 ON
    else:
        set_color(0, 0, 0)        # 밝으면 OFF
    time.sleep(0.3)
