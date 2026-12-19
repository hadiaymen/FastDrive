"""V3 seed data: skill templates, theory bank, practice tests.

Idempotent create-if-absent (matched by natural keys); owner edits are
never overwritten. Theory questions are original internal-practice
material written for FirstGear — not official RTO exam content.
"""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.training import (
    DrivingSkill, PracticeTest, SkillCategory, TheoryAnswerOption,
    TheoryCategory, TheoryQuestion,
)

# (category, description, [(skill, is_essential), ...])
CAR_TEMPLATE: list[tuple[str, str, list[tuple[str, bool]]]] = [
    ("A. Vehicle Familiarisation & Controls",
     "Cockpit setup and basic vehicle controls.", [
         ("Cockpit checks and seat/mirror adjustment", False),
         ("Steering control", False),
         ("Clutch control", False),
         ("Accelerator control", False),
         ("Brake control", True),
         ("Gear changing", False),
         ("Handbrake use", False),
         ("Dashboard warning lights", False),
     ]),
    ("B. Moving Off & Stopping",
     "Starting, stopping and hill work.", [
         ("Moving off safely", True),
         ("Stopping smoothly at a chosen point", False),
         ("Hill start", False),
         ("Angle start", False),
         ("Emergency stop", True),
     ]),
    ("C. Road Awareness & Positioning",
     "Observation, positioning and space management.", [
         ("Mirror usage", True),
         ("Blind-spot checks", True),
         ("Lane positioning", False),
         ("Safe following distance", True),
         ("Speed management", True),
         ("Hazard identification", True),
         ("Pedestrian awareness", True),
         ("Junction observation", True),
     ]),
    ("D. Traffic Handling",
     "Driving with other traffic.", [
         ("Traffic signal compliance", True),
         ("Roundabouts", False),
         ("Turning left and right at junctions", False),
         ("Overtaking safely", True),
         ("Meeting oncoming traffic", False),
         ("Driving in traffic flow", False),
     ]),
    ("E. Parking & Manoeuvres",
     "Low-speed manoeuvres and parking.", [
         ("Parallel parking", False),
         ("Reverse parking", False),
         ("Bay parking", False),
         ("Reversing in a straight line", False),
         ("Three-point turn", False),
         ("U-turn", False),
     ]),
    ("F. Safety & Decision Making",
     "Defensive driving and judgement.", [
         ("Defensive driving", True),
         ("Anticipation and planning ahead", True),
         ("Driving in rain and poor visibility", False),
         ("Night driving", False),
         ("Independent driving and route following", False),
         ("Fuel-efficient driving", False),
     ]),
]

TWO_WHEELER_TEMPLATE: list[tuple[str, str, list[tuple[str, bool]]]] = [
    ("Vehicle Familiarisation",
     "Controls, checks and protective gear.", [
         ("Pre-ride checks", True),
         ("Helmet and protective gear use", True),
         ("Controls and switches", False),
         ("Mounting, dismounting and stand use", False),
     ]),
    ("Basic Riding Control",
     "Throttle, brakes, gears and balance.", [
         ("Throttle control", False),
         ("Clutch and gear changing (where applicable)", False),
         ("Front brake control", True),
         ("Rear brake control", True),
         ("Balance at low speed", True),
         ("Moving off and stopping smoothly", False),
     ]),
    ("Road Awareness",
     "Observation and positioning on two wheels.", [
         ("Mirror usage and shoulder checks", True),
         ("Road positioning", True),
         ("Safe following distance", True),
         ("Hazard identification", True),
         ("Pedestrian awareness", True),
     ]),
    ("Traffic Handling",
     "Riding with other traffic.", [
         ("Traffic signal compliance", True),
         ("Junctions and roundabouts", False),
         ("Overtaking safely", True),
         ("Speed management", True),
     ]),
    ("Parking & Manoeuvres",
     "Slow-speed control and parking.", [
         ("Slow-speed turns", False),
         ("U-turn", False),
         ("Parking and centre-stand use", False),
         ("Riding in a straight line at walking pace", False),
     ]),
    ("Safety & Decision Making",
     "Defensive riding and judgement.", [
         ("Defensive riding", True),
         ("Anticipation and planning ahead", True),
         ("Riding in rain and poor visibility", True),
         ("Night riding", False),
     ]),
]

THEORY_CATEGORIES = [
    ("Traffic Signs", "Meaning of common road signs used in India."),
    ("Traffic Rules", "Right of way, signals, speed and road rules."),
    ("Driving Knowledge", "Vehicle control, safety and good practice."),
]

# (category, difficulty, question, [options], correct_index, explanation)
THEORY_QUESTIONS: list[tuple[str, str, str, list[str], int, str]] = [
    # --- Traffic Signs ---
    ("Traffic Signs", "beginner",
     "A triangular sign with a red border generally warns you about what?",
     ["A hazard ahead", "A parking area", "A fuel station", "A toll plaza"],
     0, "Triangular red-bordered signs are warning signs: slow down and "
        "prepare for the hazard shown."),
    ("Traffic Signs", "beginner",
     "What does a circular sign with a red border and a number inside usually mean?",
     ["Recommended speed", "Maximum speed limit", "Minimum speed limit",
      "Distance to the next town"],
     1, "A red-ringed circle with a number is a mandatory maximum speed limit."),
    ("Traffic Signs", "beginner",
     "A sign showing a pedestrian walking inside a triangle tells you to expect what?",
     ["A bus stop", "A pedestrian crossing ahead", "A footpath ends",
      "No pedestrians allowed"],
     1, "It warns of a pedestrian crossing ahead; be ready to stop."),
    ("Traffic Signs", "beginner",
     "What does a blue circular sign with a white arrow pointing left instruct?",
     ["Turn left is prohibited", "You must turn left", "Left turn is optional",
      "Keep left of the sign"],
     1, "Blue circular signs give mandatory directions; this one means "
        "compulsory left turn."),
    ("Traffic Signs", "intermediate",
     "A sign with a red circle and a horizontal white bar across it means what?",
     ["One way street", "No entry", "Road closed for repairs",
      "Stop only for buses"],
     1, "The red disc with a white bar is the universal 'no entry' sign."),
    ("Traffic Signs", "beginner",
     "What should you do at a sign showing a school building and children?",
     ["Speed up to clear the area", "Slow down; children may cross",
      "Sound the horn continuously", "Stop and wait for a teacher"],
     1, "School-ahead signs mean children may be crossing; slow right down."),
    ("Traffic Signs", "intermediate",
     "A yellow diamond-shaped sign with a black arrow bending sharply warns of what?",
     ["A sharp bend ahead", "A diversion", "A slippery road",
      "An accident-prone junction"],
     0, "The bent arrow warns of a sharp curve; reduce speed before it."),
    ("Traffic Signs", "beginner",
     "What does a sign showing a horn with a red slash through it mean?",
     ["Horn is compulsory", "Do not sound the horn", "Horn repair shop ahead",
      "Use horn only at night"],
     1, "It marks a silence zone, such as near a hospital; do not honk."),
    ("Traffic Signs", "intermediate",
     "A triangular sign showing two arrows in opposite directions, one red, warns of what?",
     ["Two-way traffic ahead", "Overtaking allowed", "Road divides ahead",
      "Vehicles must give way"],
     0, "It warns that traffic will flow in both directions ahead."),
    ("Traffic Signs", "beginner",
     "What does a sign with a big 'P' inside a blue square indicate?",
     ["Police station", "Parking area", "Petrol pump", "Pedestrian zone"],
     1, "A blue square with 'P' marks a parking place."),
    ("Traffic Signs", "advanced",
     "A sign showing a car with wavy skid marks behind it warns of what?",
     ["A tyre shop ahead", "A slippery road surface", "Loose gravel only",
      "A racing track nearby"],
     1, "Skid marks warn the surface may be slippery; avoid harsh braking."),
    ("Traffic Signs", "intermediate",
     "What does a red-bordered triangle containing an exclamation mark mean?",
     ["General caution: hazard ahead", "Accident has occurred",
      "Road works finished", "Emergency vehicles only"],
     0, "The exclamation mark is a general warning to proceed with caution."),
    # --- Traffic Rules ---
    ("Traffic Rules", "beginner",
     "In India, vehicles normally keep to which side of the road?",
     ["Left", "Right", "Middle", "Whichever is empty"],
     0, "India drives on the left; overtake on the right."),
    ("Traffic Rules", "beginner",
     "At a red traffic light, what must you do?",
     ["Slow down and proceed if clear", "Stop before the stop line",
      "Stop only if police are present", "Turn left immediately"],
     1, "Red means stop behind the stop line until green."),
    ("Traffic Rules", "beginner",
     "A flashing amber/yellow light at a junction means what?",
     ["Stop completely", "Proceed with caution", "Speed up",
      "The signal is broken, ignore it"],
     1, "Flashing amber means slow down and proceed carefully."),
    ("Traffic Rules", "intermediate",
     "When two vehicles reach an uncontrolled junction at the same time, who goes first?",
     ["The bigger vehicle", "The vehicle on the right",
      "The vehicle that honks first", "The faster vehicle"],
     1, "Give way to traffic approaching from your right."),
    ("Traffic Rules", "beginner",
     "You should overtake another vehicle from which side?",
     ["Left side", "Right side", "Either side", "Only on curves"],
     1, "Overtake on the right after checking mirrors and signalling."),
    ("Traffic Rules", "intermediate",
     "What is the safest action when an ambulance with siren approaches from behind?",
     ["Speed up ahead of it", "Move aside and let it pass",
      "Stop in the middle of the road", "Follow it closely"],
     1, "Give way to emergency vehicles by moving aside safely."),
    ("Traffic Rules", "beginner",
     "Wearing a seat belt in a car is required for whom?",
     ["Only the driver", "Driver and front passenger at minimum",
      "Nobody on short trips", "Only on highways"],
     1, "Seat belts are mandatory and save lives even at low speeds."),
    ("Traffic Rules", "advanced",
     "On a road with a solid white centre line, you may cross it to overtake when?",
     ["Anytime it looks clear", "Never; crossing a solid line is not allowed",
      "Only at night", "Only if the vehicle ahead is slow"],
     1, "A solid centre line must not be crossed for overtaking."),
    ("Traffic Rules", "intermediate",
     "Before turning right at a junction, you should first do what?",
     ["Speed up", "Check mirrors, signal, and position correctly",
      "Sound the horn and turn", "Flash headlights"],
     1, "Mirror-signal-manoeuvre: check, indicate, then turn when safe."),
    ("Traffic Rules", "beginner",
     "Using a hand-held mobile phone while driving is what?",
     ["Allowed at signals", "An offence and a major distraction",
      "Allowed with one hand on the wheel", "Allowed below 30 km/h"],
     1, "Hand-held phone use while driving is illegal and dangerous."),
    ("Traffic Rules", "intermediate",
     "At a zebra crossing with pedestrians waiting to cross, you should what?",
     ["Drive around them", "Stop and let them cross",
      "Honk so they hurry", "Speed up before they step out"],
     1, "Pedestrians have priority at zebra crossings; stop for them."),
    ("Traffic Rules", "advanced",
     "Driving under the influence of alcohol in India is punishable and also does what?",
     ["Improves reaction time", "Slows reactions and impairs judgement",
      "Only affects night vision", "Has no effect below the limit"],
     1, "Alcohol slows reactions and impairs judgement; never drink and drive."),
    # --- Driving Knowledge ---
    ("Driving Knowledge", "beginner",
     "What is the main purpose of the clutch in a manual car?",
     ["To steer", "To disconnect the engine from the wheels for gear changes",
      "To brake faster", "To start the engine"],
     1, "The clutch temporarily disconnects engine power so gears can change."),
    ("Driving Knowledge", "beginner",
     "Before moving off, which checks should you make?",
     ["Only the fuel gauge", "Mirrors and blind spots, then signal",
      "Only the rear-view mirror", "No checks if the road looks empty"],
     1, "Check mirrors and blind spots and signal before moving off."),
    ("Driving Knowledge", "intermediate",
     "In heavy rain, why should you increase your following distance?",
     ["To see the scenery", "Braking distances grow on wet roads",
      "To save fuel", "Rain makes cars faster"],
     1, "Wet roads roughly double braking distance; leave a bigger gap."),
    ("Driving Knowledge", "beginner",
     "What does the handbrake mainly do?",
     ["Stops the car at speed", "Holds the car stationary when parked",
      "Changes gears", "Locks the steering"],
     1, "The parking brake holds the vehicle still, especially on slopes."),
    ("Driving Knowledge", "intermediate",
     "If your brakes feel spongy and the pedal sinks, what should you do?",
     ["Keep driving slowly", "Stop safely and get the brakes checked",
      "Pump the accelerator", "Use only the handbrake at speed"],
     1, "A spongy pedal signals a brake fault; stop and seek help."),
    ("Driving Knowledge", "beginner",
     "Why adjust your seat and mirrors before driving?",
     ["For comfort only", "To reach controls and see clearly all around",
      "It is optional for short trips", "To look taller"],
     1, "Correct setup gives full control and the best view."),
    ("Driving Knowledge", "advanced",
     "Aquaplaning happens when what occurs?",
     ["Tyres ride on a film of water and lose grip",
      "The engine overheats", "Brakes lock on gravel",
      "Steering becomes heavy"],
     0, "At speed on standing water tyres can lose contact; slow down."),
    ("Driving Knowledge", "intermediate",
     "When driving downhill for a long stretch, the best practice is to what?",
     ["Ride the brakes continuously", "Use a lower gear for engine braking",
      "Switch off the engine", "Shift to neutral"],
     1, "A lower gear controls speed and prevents brake overheating."),
    ("Driving Knowledge", "beginner",
     "A red oil-pressure warning light while driving means what?",
     ["Top up fuel soon", "Stop safely; the engine may be damaged",
      "Ignore it until service", "The lights are on"],
     1, "Low oil pressure can destroy the engine; stop and switch off."),
    ("Driving Knowledge", "intermediate",
     "What is the two-second rule used for?",
     ["Gear changes", "Keeping a safe following distance",
      "Checking mirrors", "Parking"],
     1, "Stay at least two seconds behind the vehicle ahead in dry weather."),
    ("Driving Knowledge", "beginner",
     "Before reversing, the safest approach is to what?",
     ["Reverse quickly", "Check all around, including behind the car",
      "Only use the rear-view mirror", "Honk and reverse"],
     1, "Look all around for children and obstacles before reversing."),
    ("Driving Knowledge", "advanced",
     "If a tyre bursts at speed, what should you do first?",
     ["Brake hard immediately", "Hold the steering firmly and slow gradually",
      "Turn sharply to the shoulder", "Accelerate to stabilise"],
     1, "Grip the wheel, ease off the accelerator, and slow down gently."),
]

PRACTICE_TESTS = [
    {
        "title": "Traffic Signs & Rules Practice",
        "description": "Internal practice test by FirstGear Driving School. "
                       "This is not an official RTO exam.",
        "duration_minutes": 20, "question_count": 15,
        "passing_percentage": 60,
        "categories": ["Traffic Signs", "Traffic Rules"],
    },
    {
        "title": "Driving Knowledge Practice",
        "description": "Internal practice test by FirstGear Driving School. "
                       "This is not an official RTO exam.",
        "duration_minutes": 15, "question_count": 10,
        "passing_percentage": 60,
        "categories": ["Driving Knowledge", "Traffic Rules"],
    },
]


def _seed_skill_template(db: Session, template, vehicle_type: str) -> None:
    for cat_order, (name, description, skills) in enumerate(template):
        category = db.scalar(select(SkillCategory).where(
            SkillCategory.name == name,
            SkillCategory.vehicle_type == vehicle_type))
        if category is None:
            category = SkillCategory(
                name=name, description=description, vehicle_type=vehicle_type,
                is_active=True, display_order=cat_order)
            db.add(category)
            db.flush()
        for skill_order, (skill_name, essential) in enumerate(skills):
            existing = db.scalar(select(DrivingSkill).where(
                DrivingSkill.category_id == category.id,
                DrivingSkill.name == skill_name))
            if existing is None:
                db.add(DrivingSkill(
                    category_id=category.id, name=skill_name,
                    is_essential=essential, is_active=True,
                    display_order=skill_order))
        db.flush()


def seed_training(db: Session) -> None:
    """Create V3 templates/theory/tests if absent (never overwrite)."""
    _seed_skill_template(db, CAR_TEMPLATE, "car")
    _seed_skill_template(db, TWO_WHEELER_TEMPLATE, "two_wheeler")

    categories: dict[str, TheoryCategory] = {}
    for order, (name, description) in enumerate(THEORY_CATEGORIES):
        category = db.scalar(select(TheoryCategory).where(
            TheoryCategory.name == name))
        if category is None:
            category = TheoryCategory(
                name=name, description=description,
                display_order=order, is_active=True)
            db.add(category)
            db.flush()
        categories[name] = category

    for category_name, difficulty, text, options, correct, explanation \
            in THEORY_QUESTIONS:
        existing = db.scalar(select(TheoryQuestion).where(
            TheoryQuestion.question_text == text))
        if existing is not None:
            continue
        question = TheoryQuestion(
            category_id=categories[category_name].id, question_text=text,
            difficulty_level=difficulty, explanation=explanation,
            is_active=True)
        db.add(question)
        db.flush()
        for index, option_text in enumerate(options):
            db.add(TheoryAnswerOption(
                question_id=question.id, option_text=option_text,
                is_correct=index == correct, display_order=index))
        db.flush()

    for spec in PRACTICE_TESTS:
        existing = db.scalar(select(PracticeTest).where(
            PracticeTest.title == spec["title"]))
        if existing is not None:
            continue
        db.add(PracticeTest(
            title=spec["title"], description=spec["description"],
            duration_minutes=spec["duration_minutes"],
            question_count=spec["question_count"],
            passing_percentage=spec["passing_percentage"],
            difficulty_level=None,
            category_ids=[str(categories[name].id)
                          for name in spec["categories"]],
            randomize_questions=True, show_explanations=True, is_active=True))
        db.flush()
