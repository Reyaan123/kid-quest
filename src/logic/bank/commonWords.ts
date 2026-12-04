/**
 * A small list of everyday English words (grades K-5 reading vocabulary plus near neighbours of the
 * spelling banks). Generated misspellings that land on one of these are rejected, so a wrong choice
 * such as "plant" (for "planet") or "fried" (for "friend") is never offered as a misspelling.
 */
const TEXT = `
a able about above across act add after again age ago air all almost alone along also always am an and
angry animal another answer any apple are area arm around art as ask at ate away baby back bad bag ball
band bank bar base bat bath be bean bear beat bed bee been bell belt bend bent best bet big bike bill bin
bird bit bite black blame blank blast bleed blend blind block blow blue board boat body bold bone book boot
born both bowl box boy brain branch brave bread break brick bridge bright bring brook broom brown brush bug
build built bump burn bus bush busy but buy by cab cage cake call calm came camp can candy cap car card care
carry case cast cat catch cave cell chain chair chalk chance change chart chase cheek cheer chest chick child
chin chip clam clap class claw clay clean clear clerk clip clock close cloth cloud clown club coat cold come
cone cook cool cop copy corn cost cot could count cow crab craft crash crawl crib crop cross crow crowd crown
cry cub cup cut dad dam damp dance dark dart dash date dawn day deaf dear deep deer den desk dig dim dime dip
dirt dish do dock doe dog doll done door dot down draw dream dress drew drink drip drive drop drum dry duck
dug dust each ear earn earth east easy eat edge egg eight else end enter even ever every eye face fact fail
fair fall false fame fan far farm fast fat fed feel feet fell felt fence few field fig fill film find fine
fire firm first fish fit five fix flag flame flap flat flew flip float flock floor flow fly foam fog fold
folk food fool foot for force forest forget fork form fort found four fox frame free fresh fried friend frog
from front fruit full fun fur gain game gap gas gate gave gear gem get gift girl give glad glass glow glue go
goal goat gold gone good got grab grade grain grape grass gray great green greet grew grid grin grip ground
group grow guess guide gum gym had hair half hall ham hand hang happy hard has hat hate have hay he head heal
heap hear heard heart heat heavy hen her here hid hide high hill him hint hip his hit hive hold hole home hop
hope horn horse hot hour house how hug huge hum hunt hurry hurt ice idea if in ink inn inside into is it its
jam jar jaw jet job jog join joke joy jug juice jump just keep kept key kick kid kind king kiss kit kite knee
knew knife knit knock knot know lab lad lake lamb lamp land lane large last late laugh lawn lay lazy lead leaf
leak lean learn leave led left leg lend less let letter lick lid lie life lift light like lime line link lion
lip list listen little live load loaf loan lock log long look loop lose loss lost lot loud love low luck lump
lunch mad made mail main make male mall man many map mark mask mass mat match may me meal mean meat meet melt
men mess met mice mild mile milk mill mind mine mint miss mix moan mob mode mole mom moon more most moth mouse
mouth move much mud mug must my nail name nap near neat neck need nest net never new next nice night nine no
nod noise none noon nor north nose not note now nut oak oat odd of off often oil old on once one only open or
orange other our out oven over owl own pace pack pad page paid pail pain paint pair pan pants paper park part
party pass past pat path paw pay pea peace peach pear peg pen pet pick pie piece pig pile pin pine pink pipe
place plain plan plane plant plate play plot plug plum plus pocket point pole pond pony pool poor pop pot pour
pray press pretty price print prize pull pump punch pup pure push put quack queen quick quiet quit quiz race
rack rag rail rain raise ran ranch rang rat rate raw ray reach read ready real red rent rest rice rich ride
right ring rip rise river road roar rob rock rod roll roof room root rope rose rough round row rub rug rule run
rush sack sad safe said sail salt same sand sang sat save saw say scale scare scarf school score sea seal seat
second see seed seem seen self sell send sent set seven sew shade shake shall shape share shark sharp she sheep
sheet shelf shell shine ship shirt shoe shone shook shop shore short shot should show shut sick side sight sign
silk sill silly sing sink sip sir sister sit six size skate skin skip skirt sky slam sled sleep slid slide slim
slip slow small smart smell smile smoke snack snail snake snap snow so soap sock soft soil sold some son song
soon sore sort soul sound soup sour south space spare speak speed spell spend spent spin spoon sport spot spray
spring square stack staff stage stair stamp stand star start state stay steam steel step stick still sting stir
stone stood stop store storm story stove straw stream street strip strong such sugar suit sum summer sun sunny
sure swam swan swap sweet swim swing sword table tail take talk tall tank tap tape task taste taught tea teach
team tear tell ten tent test than thank that the their them then there these they thick thin thing think third
this those though thread three threw throw thumb thy tick tide tie tiger tight till time tin tiny tip tire to
toad today toe told tomb too took tool tooth top torn toss touch tour towel tower town toy track trade trail
train trap tray tree trip truck true trunk trust try tub tug tune turn twin two under until up upon us use
usual van vase vest very view visit voice vote wag wage wait wake walk wall want war warm was wash wasp watch
water wave wax way we weak wear weed week weep weigh well went were west wet whale what wheat wheel when where
which while whip white who whole whom whose why wide wife wild will win wind wine wing wink wipe wire wise wish
with wolf wood wool word wore work world worm worn would wrap wrist write wrong yard yarn year yell yes yet you
young your zebra zero zip zone zoo
plane planet plant plate friend fried fry gather garden garter pencil pen pencils people puppy penny pony
thunder thinner their there they them then than thin thing thought through though tough thorn
clime climb limb lime lie lit light right write rite night knight nit
sad said sod sand send sound sound wake week weak wick they're who's it's whom whose whether wrote sung tile beak deed art tow pare peer dear bare
feather leather weight height wait eight board border boxed bored role roll rule robe herd heard hard through three thrown plain plan plane brake break brave brace coarse course coach coast piece peace pierce price principle prince precious affect effect affair afford stationary station stations council counsel cousin cancel its is his
wake week weak wick wok wed wend
know no now nee new knew gnu
bridge ridge badge edge hedge fudge budge
which witch wish with wick which
beautiful because bought brought caught daughter eight enough favorite friend
friends heard island knew might minute money mother neighbor nothing often once
people please probably question remember science shoes should something sometimes
straight sugar surprise thought through together tomorrow trouble truly usually
weather weigh whole wonder would write
`
export const COMMON_WORDS: ReadonlySet<string> = new Set(TEXT.split(/\s+/).filter(Boolean))
