from machine import Pin, PWM
import time

# M07. 피에조 부저 알림음 & 경보 사이렌 (D23)
buzzer = PWM(Pin(23))
buzzer.duty(0)

def play_tone(freq, duration):
    if freq > 0:
        buzzer.freq(freq)
        buzzer.duty(400)
    time.sleep(duration)
    buzzer.duty(0)
    time.sleep(0.05)

# 환영 멜로디 (도-미-솔-높은도)
welcome_notes = [(262, 0.2), (330, 0.2), (392, 0.2), (523, 0.4)]

print("1) 스마트홈 환영 멜로디 재생")
for f, d in welcome_notes:
    play_tone(f, d)

time.sleep(0.6)

print("2) 보안 경보 사이렌 테스트")
for _ in range(3):
    play_tone(880, 0.25)
    play_tone(660, 0.25)

buzzer.duty(0)
print("부저 테스트 완료")
