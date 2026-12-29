from machine import Pin, ADC, PWM
import dht
import time

# ==================================================
# [종합 프로젝트] 우리 가족 맞춤형 AIoT 스마트홈
# 이름/모둠: (여기에 입력)
# 프로젝트 주제: 야간 자동 조명 + 스마트 현관 + 온습도 알람
# ==================================================

# 1. 입력 센서 설정
touch_open = Pin(17, Pin.IN)
touch_close = Pin(5, Pin.IN)
cds = ADC(Pin(36))
cds.atten(ADC.ATTN_11DB)
env = dht.DHT11(Pin(14))

# 2. 출력 액추에이터 설정
pwm_r = PWM(Pin(25), freq=1000)
pwm_g = PWM(Pin(26), freq=1000)
pwm_b = PWM(Pin(27), freq=1000)
servo = PWM(Pin(13), freq=50)
buzzer = PWM(Pin(23))
buzzer.duty(0)

DARK_LIMIT = 2000
TEMP_ALERT = 28

def set_color(r, g, b):
    pwm_r.duty(r)
    pwm_g.duty(g)
    pwm_b.duty(b)

def set_door(angle):
    duty = int(26 + (max(0, min(180, angle)) / 180) * (128 - 26))
    servo.duty(duty)

def beep(freq=523, sec=0.15):
    buzzer.freq(freq)
    buzzer.duty(350)
    time.sleep(sec)
    buzzer.duty(0)

print("=== AIoT 스마트홈 종합 시스템 가동 ===")
set_door(15)
tick = 0
temp, humi = 24, 50

while True:
    # 터치로 현관문 열기/닫기
    if touch_open.value() == 1:
        print("[현관] 문 열림")
        set_door(100)
        beep(523, 0.15)
    elif touch_close.value() == 1:
        print("[현관] 문 닫힘")
        set_door(15)
        beep(392, 0.15)

    # 2초마다 온습도 측정 (0.2초 * 10)
    if tick % 10 == 0:
        try:
            env.measure()
            temp = env.temperature()
            humi = env.humidity()
            print("[환경] 온도:", temp, "°C | 습도:", humi, "%")
        except OSError:
            pass

    # 자동 조명 & 고온 경고
    light = cds.read()
    if temp >= TEMP_ALERT:
        set_color(950, 0, 0)       # 고온 경고 빨강
    elif light < DARK_LIMIT:
        set_color(850, 700, 450)   # 야간 자동 무드등
    else:
        set_color(0, 0, 0)

    tick += 1
    time.sleep(0.2)
