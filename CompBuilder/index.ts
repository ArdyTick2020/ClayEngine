import { dfArray, dfBoolean, dfNumber, dfString, dfObject, dfFunction, dfMap } from './core/PropTypeWrap'
import type { ABCNode, HTMLAttributes, HTMLEvents, HTMLSlots, HTMLChildrenNodes } from './core/NodeAttribute'
import type { ComponentDescriptor, TempleteComponent, LogicComponent, CommandComponent, SetupContext } from './core/CompAttribute'
import { NodeBuilder } from './NodeBuilder'
import { ComponentBuilder } from './ComponentBuilder'

export { NodeBuilder, ComponentBuilder, dfArray, 
    dfBoolean, dfNumber, dfString, 
    dfObject, dfFunction, dfMap 
}
export type { ABCNode, HTMLAttributes, HTMLEvents, 
    HTMLSlots, HTMLChildrenNodes, ComponentDescriptor, 
    TempleteComponent, LogicComponent, CommandComponent, 
    SetupContext 
}