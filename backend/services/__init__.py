"""
Services package for Regatta Platform.

Pacchetto centrale della Business Logic della piattaforma regate:
- Gestione inventario vele dichiarate per barca (Modulo 1 - Iscrizioni/Stazza)
- Recapito comunicazioni e avvisi (Modulo 1 - Albo Ufficiale dei Comunicati)
"""

# Import del servizio inventario vele:
# - 'sail_inventory_service': istanza singleton già pronta per eseguire operazioni (es. registra_vela())
# - 'SailInventoryService': la classe stessa, utile per annotazioni di tipo nei parametri
from backend.services.sail_inventory_service import (
    sail_inventory_service, 
    SailInventoryService
)

# Import del servizio comunicazioni e albo ufficiale:
# - 'notification_service': istanza singleton per inviare email o avvisi di regata
# - 'NotificationService': classe per typing e dependency injection
from backend.services.notification_service import (
    notification_service, 
    NotificationService
)

# __all__ definisce l'interfaccia pubblica esplicita del pacchetto:
# Stabilisce con precisione quali oggetti rendere visibili all'esterno,
# guidando l'autocompletamento dell'IDE (es. VS Code) e regolando
# il comportamento in caso di "from backend.services import *"
__all__ = [
    "sail_inventory_service",
    "SailInventoryService", 
    "notification_service",
    "NotificationService"
]