from datetime import timedelta
from random import randint, sample, shuffle

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.generics import GenericAPIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .models import ArenaMatch, SkillCategory

WORDS = {
    "ru": "орбита луч старт ракета космос свет планета небо поток звезда берег полёт комета трасса гонка ветер путь облако скорость горизонт рассвет луна ритм север",
    "en": "orbit star sky moon light sail rocket planet comet path breeze race night engine pilot galaxy sunrise cloud speed solar flight space crystal wind",
    "tg": "осмон моҳ ситора замин офтоб нур роҳ суръат кайҳон парвоз абр шамол баҳор шаб рӯз равшан киштӣ сафар шаҳр кӯҳ дарё об вақт дӯст",
}
WORDS["ru"] += (
    " арбуз атаки бабушка базаре балконе бассейна башню без белая бесшумно билетами бинокль"
    " биркой блокнота бумаги бумажные были было быстрее быстро вагона важным вдоль вдруг"
    " величины вернулся вершины весь ветер ветки веткой ветра вечером вещами взял видимо"
    " видно видны видом вместе вместо внутри воды вокзала волнам воротам впервые вратарь"
    " время всегда всего встретил всю выбежал выбери выбирал выбрал выбрали выдала выдержал"
    " выключил выпал выпиши выполз вырос высокий вытащил вышел герой глины горлом горному"
    " город города горы горячими границы гроза грома даже далёкого датчик два дверей"
    " двери дверь движений двор двора дворе дедушка день деревню диктофон длинная дне"
    " дождя долго домой дороги дорогу дорожках доске древнего друга другой его единицы"
    " ели ему если ещё ждал ждала жёлтыми забору забыл задачу заменить заметил"
    " заметить запах записал запиши запуск застала затем затемно зато звуки здании зеркала"
    " зимними зонты идут именно инженер иногда искал искали исчезла июлю кабель каждое"
    " каждый как каменную камере камыши капли карту карты качает качелей класс клубника"
    " ключ книга книгу когда команда комнаты конце концерта конём коробка коробки короткое"
    " короткую кот которая которому которую который кофе краб край красивой кратеров краю"
    " края круг крыльца крыше крыши кувшин куда курсор кусок кусочек кухне легко"
    " лежал лета лист листья луну любой магазины маршрут мастер мат матча машинку"
    " между мелодию меня меняется места месяц мигал минут минуту миску мне много"
    " могу модель моего можно молний монет морю мост мосту музее музыкант мяча"
    " навесом найти нами нас научился начал начали началом начнётся наш нашего нашей"
    " нашлась нашёл нашёлся него неделю ней неровные нижней ним них новый номером"
    " ноты ночью нём обогнул обороте обратно обходить обычная огни один одно одной"
    " озере оказался окна окне она описания осенью оставлял осталась осталось ответ открыл"
    " открытку отложить очереди ошибку падает пакетик пальцев памяти папа партии пахло пекарня"
    " первая первого первом первые первый перевалу перед передача петляет пешку пилот пирога"
    " письмом плаванию плавных планеты площадки площадь плёнка повороте погасли под поднять поезда"
    " поймал пока показал полдень положил полчаса поля полях полёт помощью попросил попутный"
    " порта после поспела привале приведи придумал принёс прислала пришлось проверил проверь провести"
    " провода прокол проложил проплыл прохожие прочитай прямо птиц пустой пустом пчёлы пыталась"
    " пяти пять равные раз разбудил разных разумен ракеты рассвете рассказа редкие река"
    " реки рецепт решить рисунка ритм ритма робот ровно ровный розовый рыбак рыжий"
    " ряду ряды сам самой самый сапог сбился свежий света светом свистка сегодня"
    " секунды семечек семь семье семян середине сестра сидела системе сколько скрип скрылся"
    " следов следы слово слышны смотрела снег снова собрали сова солнце сосед соседние"
    " список способ стала станции старого старой старом старый стоило стопку стороны стояла"
    " странах страницу строку стук стулья субботам считали сыграл таза тайна телескоп тени"
    " тень теперь теплице тикают тихие тонкая торговые тот точно тумане тянулась угадать"
    " уже узким улицы уроке условие услышали успел успело уступит утро утром фигур"
    " физики фильм финал фонтаном формулу ходу хозяин холмами цвет цветные целую центру"
    " цепочка цифры части часть часы чем чемодане через четыре чинит что чтобы"
    " шкафчика школы школьной школьный шнурки щебет экране элемент этот ягоду ярлыки"
)
WORDS["en"] += (
    " about adjusted advance after again ages alarm all along already always ancient"
    " and answer apart appear appeared apple apricots around arrived asked attached attack"
    " audience back baker bakery balcony ball basin beat been bees before began"
    " behind below bend between bicycles birdsong bit blinked blooming board boats book"
    " boot boots borrowed bottom bouncing boundary bowl box branch bread breeze bridge"
    " brought built bus but cable came camera can car carriage cat caught"
    " chairs change check choosing chosen city class clay clear climb clock closed"
    " clothes clouds coffee coins coloured comes compare concert could counted crab craters"
    " crawled cursor cut dad dawn delayed digits dignity dim distant door down"
    " draw drawing each early easy edge edges element empty ended ending engine"
    " engineer entire equal even evening ever every everyone expect explain failed family"
    " faster faulty fell fence few film find fingers finished fir first five"
    " fixes flash focus fog folded for forgot formed found fountain four fresh"
    " friend from gates gentle grandma grandpa great guess had half halfway happen"
    " hear held help her hero hills himself his hold hole home hour"
    " how ideas inner inside into invented its jug july just keep key"
    " kitchen knight labels lake last later launch launched lay leaned led left"
    " lengths let letter library light lights like line list little locker long"
    " looking lost lowest lump lunch many map marched market match matched maya"
    " memory met midfield mind minute mirror model month moon morning most mountain"
    " museum music musician mystery narrow near neck next noon notebook now number"
    " off old one only opened orange ordinary other our out outside owl"
    " packet packing pad page painted paper park part pass path paused pawn"
    " peaks people physics picked pictures pie pieces pilot pink placed planet planned"
    " play played pointed porch port postcard postman potter practice program pulled question"
    " queue race railway raised ran reached read receive recipe recorded reeds remained"
    " replace results return rhythm right ripe river road robot rocket roll roof"
    " room rough row rows rumble same sat scenery screen sea seats seconds"
    " see seeds sender sensor sent set seven shadow shaped she sheet shelter"
    " shining shops short shortcut showed side silently sister slipped small smallest smell"
    " smelled snow soft soon sounds spent spinning spot spotting square squeak stack"
    " stage staring start started station steady steer stepped still stone stop stopped"
    " storm story straight strong suitcase summer sun sundial sunrise surprise swimming swings"
    " tag tall taste team tested than that the them thing think this"
    " through thunder ticket ticking tied time tiny today told took toward towards"
    " tower town toy trail train tree trees tried trip try tube turn"
    " turned two under using vanished very village visited waited waiting walk walked"
    " was water waves way week went were what wheel when where whether"
    " while white wind winding window winds winter wires with woke wooden word"
    " would write yard you your"
)
WORDS["tg"] += (
    " китоб дафтар қалам мактаб дониш омӯзгор синф забон калима сухан матн ҷумла"
    " китобхона саҳар кӯча ҳаво борон барф гул боғ себ мева замон шом"
    " ҷангал дарахт сабз сурх кабуд ҷавон кӯдак модар падар оила хона равзана"
    " дарвоза деҳа бозор девор хонача парранда моҳӣ асп шер рӯбоҳ обод кӯл"
    " чашма мавҷ уқёнус баҳр садо суруд мусиқӣ расм ранг хурд калон ором"
    " баланд дур наздик имрӯз фардо дирӯз сол моҳтоб ҷаҳон хабар дил меҳр"
    " умед орзу даста бозӣ дақиқа соат рафиқ ёрӣ кор меҳнат ҳунар касб"
    " таҷриба рақам ҳисоб савол ҷавоб мисол нақша саҳифа ҳарф телефон барнома тугма"
    " экран шабака парчам кишвар осорхона театр меҳмон роҳбар саёҳат саёра кишоварз кӯчаҳо"
    " осоиш сабад анҷир ангур зардолу баҳона гандум пахта кӯҳсор санг бориш хурсанд"
    " баҳор тобистон тирамоҳ зимистон чароғ нурҳо равшанӣ қадам роҳрав бино мошин пул"
    " саҳро дашт"
)
for lang in WORDS:
    WORDS[lang] = " ".join(dict.fromkeys(WORDS[lang].split()))
LIMIT = 120000


class Setup(serializers.Serializer):
    length = serializers.ChoiceField(choices=["short","normal"],default="normal")
    mode = serializers.ChoiceField(choices=["race","math","pair","subject"])
    pace = serializers.ChoiceField(choices=[0,100,180,280],default=0)
    lang = serializers.RegexField(r"^(ru|en|tg)$",default="ru")
    category = serializers.SlugField(required=False)


class Play(serializers.Serializer):
    action = serializers.ChoiceField(choices=["join","play"])
    index = serializers.IntegerField(min_value=0,required=False)
    value = serializers.CharField(max_length=250,trim_whitespace=False,required=False)


def questions(d):
    mode = d["mode"]
    if mode=="race":
        return " ".join(sample(WORDS[d["lang"]].split(),16)),d["lang"]
    if mode=="subject":
        category=get_object_or_404(SkillCategory,slug=d.get("category",""))
        rows=category.quiz_questions.filter(is_published=True).order_by("?")[:8]
        items=[[q.prompt,[q.option_a,q.option_b,q.option_c,q.option_d],q.correct_index] for q in rows]
        if not items:
            raise ValidationError("Нет опубликованных вопросов.")
        return items,category.name
    items=[]
    for i in range(10):
        a,b=randint(2,18),randint(2,15)
        if mode=="pair":
            step=randint(2,9)
            seq=[a+k*step for k in range(5)]
            missing=randint(1,4)
            answer=seq[missing]
            seq[missing]="?"
            prompt="  ·  ".join(map(str,seq))
        else:
            prompt,answer=[(f"{a} + {b}",a+b),(f"{a+b} − {a}",b),(f"{a} × {b}",a*b)][i%3]
        choices=[answer,answer+1,answer-1,answer+randint(2,6)]
        shuffle(choices)
        items.append([prompt,choices,choices.index(answer)])
    return items,""


def state(m,user,now):
    role=0 if m.host_id==user.pk else 1 if m.guest_id==user.pk else -1
    ms=int((now-m.start).total_seconds()*1000) if m.start else -1
    total=len(m.content)
    score=[0,0]
    count=[0,0]
    at=[None,None]
    events=list(m.events)
    for t,side,points in events:
        score[side]=points
        count[side]+=1
        at[side]=t
    if m.pace and ms>=0:
        finish=min(ms,LIMIT,at[0] if score[0]==total else LIMIT)
        score[1]=min(total,finish*m.pace//60000)
        if score[1]==total:
            at[1]=(total*60000+m.pace-1)//m.pace
    pair=m.mode=="pair"
    race=m.mode=="race"
    done=ms>=LIMIT or (total in score if race else sum(count)==total if pair else min(count)==total)
    result=None
    length=min(max(ms,0),LIMIT)
    if done:
        if race and total in score:
            length=min(at[i] for i in range(2) if score[i]==total)
            result=next(i for i in range(2) if score[i]==total and at[i]==length)
            if score[0]==score[1] and at[0]==at[1]:
                result=-1
        else:
            result=-1 if score[0]==score[1] else int(score[1]>score[0])
            if (sum(count)==total if pair else min(count)==total):
                length=events[-1][0]
        if pair:
            result=2
    data=dict(id=m.pk,mode=m.mode,topic=m.topic,pace=m.pace,role=role,total=total,
              names=[m.host.username,"Nova" if m.pace else m.guest.username if m.guest_id else None],
              phase="done" if done else "waiting" if not m.start else "countdown" if ms<0 else "live",
              score=score,count=count,ms=length if done else ms,limit=LIMIT,result=result,version=m.version)
    if done:
        data["events"]=events
    elif role>=0 and ms>=0:
        index=sum(count) if pair else count[role]
        if race:
            data["text"]=m.content
        elif index<total and (not pair or index%2==role):
            data["question"],data["options"]=m.content[index][:2]
            data["index"]=index
    return data


def response(data):
    return Response(data,headers={"Cache-Control":"no-store"})


class ArenaList(GenericAPIView):
    serializer_class=Setup
    permission_classes=[IsAuthenticated]

    @extend_schema(operation_id="arena_history",responses={200:{"type":"object"}})
    def get(self,request):
        u=request.user
        rooms=ArenaMatch.objects.filter(Q(host=u)|Q(guest=u)).select_related("host","guest").order_by("-created")[:20]
        topics=SkillCategory.objects.filter(quiz_questions__is_published=True).distinct().order_by("name")
        now=timezone.now()
        return response(dict(rooms=[state(m,u,now) for m in rooms],topics=list(topics.values("name","slug"))))

    @extend_schema(operation_id="arena_new",responses={200:{"type":"object"}})
    def post(self,request):
        form=Setup(data=request.data)
        form.is_valid(raise_exception=True)
        d=form.validated_data
        content,topic=questions(d)
        if d["length"]=="short":
            content=" ".join(content.split()[:8]) if d["mode"]=="race" else content[:4]
        pace=d["pace"] if d["mode"]=="race" else 0
        m=ArenaMatch.objects.create(host=request.user,mode=d["mode"],content=content,topic=topic,
            pace=pace,start=timezone.now()+timedelta(seconds=3) if pace else None)
        return response(state(m,request.user,timezone.now()))


class ArenaRoom(GenericAPIView):
    serializer_class=Play
    permission_classes=[IsAuthenticated]

    @extend_schema(responses={200:{"type":"object"}})
    def get(self,request,pk):
        m=get_object_or_404(ArenaMatch.objects.select_related("host","guest"),pk=pk)
        return response(state(m,request.user,timezone.now()))

    @extend_schema(responses={200:{"type":"object"}})
    def post(self,request,pk):
        form=Play(data=request.data)
        form.is_valid(raise_exception=True)
        d=form.validated_data
        for _ in range(5):
            m=get_object_or_404(ArenaMatch.objects.select_related("host","guest"),pk=pk)
            now=timezone.now()
            info=state(m,request.user,now)
            side=info["role"]
            if d["action"]=="join":
                if side!=-1 or m.start:
                    return response(info)
                changes=dict(guest=request.user,start=now+timedelta(seconds=3))
            else:
                if side<0:
                    raise PermissionDenied()
                if info["phase"]!="live":
                    return response(info)
                points=info["score"][side]
                value=d.get("value","")
                if m.mode=="race":
                    if len(value)<=points or not m.content.startswith(value):
                        return response(info)
                    points=len(value)
                else:
                    if "index" not in info or d.get("index")!=info["index"] or value not in ("0","1","2","3"):
                        return response(info)
                    points+=int(int(value)==m.content[info["index"]][2])
                changes=dict(events=m.events+[[info["ms"],side,points]])
            if ArenaMatch.objects.filter(pk=pk,version=m.version).update(version=m.version+1,**changes):
                return self.get(request,pk)
        raise ValidationError("Повтори действие.")
