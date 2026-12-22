#include <Servo.h>

// USB serial dashboard. JSON line output at 9600 baud.
// Keep false until the SG90 servo is physically installed and checked.
#define SERVO_INSTALLED true

const int TRIG1=6, ECHO1=7;   // fixed front HC-SR04
const int TRIG2=8, ECHO2=9;   // second HC-SR04, future servo-mounted
const int BUZZER=11;
const int MQ2_AO=A0;
const int SERVO_PIN=5;

const float DISTANCE_THRESHOLD=20.0;
const int GAS_TRIGGER=275, GAS_RESET=180;
const int LEFT_ANGLE=30, CENTER_ANGLE=90, RIGHT_ANGLE=150;

Servo scanServo;
bool smokeDetected=false;
bool scanEnabled=false;
String serialCommand;

float measureDistance(int trigPin,int echoPin){
  digitalWrite(trigPin,LOW); delayMicroseconds(2);
  digitalWrite(trigPin,HIGH); delayMicroseconds(10);
  digitalWrite(trigPin,LOW);
  unsigned long duration=pulseIn(echoPin,HIGH,25000UL);
  if(duration==0) return -1.0;
  return duration*0.0343/2.0;
}
float scanAt(int angle){
  scanServo.write(angle);
  delay(300);
  return measureDistance(TRIG2,ECHO2);
}
bool obstacle(float d){return d>0 && d<=DISTANCE_THRESHOLD;}

void handleSerialCommands(){
  while(Serial.available()){
    char c=(char)Serial.read();
    if(c=='\n' || c=='\r'){
      serialCommand.trim();
      if(serialCommand=="SCAN:START") scanEnabled=true;
      else if(serialCommand=="SCAN:STOP") scanEnabled=false;
      serialCommand="";
    }else if(serialCommand.length()<32){
      serialCommand+=c;
    }
  }
}

void setup(){
  Serial.begin(9600);
  pinMode(TRIG1,OUTPUT); pinMode(ECHO1,INPUT);
  pinMode(TRIG2,OUTPUT); pinMode(ECHO2,INPUT);
  pinMode(BUZZER,OUTPUT); digitalWrite(BUZZER,LOW);
  if(SERVO_INSTALLED){scanServo.attach(SERVO_PIN);scanServo.write(CENTER_ANGLE);delay(500);}
}

void loop(){
  handleSerialCommands();
  float front=measureDistance(TRIG1,ECHO1);
  delay(60);
  float angled=-1,left=-1,center=-1,right=-1;
  if(SERVO_INSTALLED){
    if(scanEnabled){
      left=scanAt(LEFT_ANGLE); delay(60);
      center=scanAt(CENTER_ANGLE); delay(60);
      right=scanAt(RIGHT_ANGLE);
      angled=center;
      scanServo.write(CENTER_ANGLE);
    }else{
      scanServo.write(CENTER_ANGLE);
      angled=measureDistance(TRIG2,ECHO2);
      center=angled;
    }
  }else{
    angled=measureDistance(TRIG2,ECHO2);
  }

  int gas=analogRead(MQ2_AO);
  if(gas>=GAS_TRIGGER) smokeDetected=true;
  else if(gas<GAS_RESET) smokeDetected=false;

  bool warning=obstacle(front)||obstacle(angled)||obstacle(left)||
               obstacle(center)||obstacle(right)||smokeDetected;
  digitalWrite(BUZZER,warning?HIGH:LOW);

  Serial.print("{\"front\":");Serial.print(front,1);
  Serial.print(",\"angled\":");Serial.print(angled,1);
  Serial.print(",\"left\":");Serial.print(left,1);
  Serial.print(",\"center\":");Serial.print(center,1);
  Serial.print(",\"right\":");Serial.print(right,1);
  Serial.print(",\"angle\":");Serial.print(SERVO_INSTALLED?CENTER_ANGLE:-1);
  Serial.print(",\"servo_ready\":");Serial.print(SERVO_INSTALLED?"true":"false");
  Serial.print(",\"scan_enabled\":");Serial.print(scanEnabled?"true":"false");
  Serial.print(",\"mq2\":");Serial.print(gas);
  Serial.print(",\"smoke\":");Serial.print(smokeDetected?"true":"false");
  Serial.print(",\"warning\":");Serial.print(warning?"true":"false");
  Serial.print("}");
  Serial.println();
  delay(100);
}
