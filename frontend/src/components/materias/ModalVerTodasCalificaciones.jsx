import React, { useState } from 'react';
import {
    Button,
    Modal,
    ModalOverlay,
    ModalContent,
    ModalHeader,
    ModalCloseButton,
    ModalBody,
    ModalFooter,
    Table,
    Thead,
    Tbody,
    Tr,
    Th,
    Td,
    IconButton,
    Tooltip,
    Text,
} from '@chakra-ui/react';
import { VscEye } from 'react-icons/vsc';

const ModalVerTodasCalificaciones = ({ estudiante, curso, notas }) => {
    const [isOpen, setIsOpen] = useState(false);

    const handleOpen = () => setIsOpen(true);
    const handleClose = () => setIsOpen(false);

    return (
        <>
            <IconButton
                icon={<VscEye />}
                colorScheme="blue"
                variant="ghost"
                aria-label="Ver todas las notas"
                onClick={handleOpen}
            />
            <Modal isOpen={isOpen} onClose={handleClose} size="xl">
                <ModalOverlay />
                <ModalContent>
                    <ModalHeader>
                        Notas de {estudiante?.nombres + ' ' + estudiante?.apellidos} - {curso?.nombre}
                    </ModalHeader>
                    <ModalCloseButton />
                    <ModalBody>
                        {notas ? (
                            <Table variant="unstyled">
                                <Thead>
                                    <Tr>
                                        <Th>Periodo</Th>
                                        <Th>Nota</Th>
                                    </Tr>
                                </Thead>
                                <Tbody>
                                    <Tr key={1}>
                                        <Td>I</Td>
                                        <Td>{notas.bimestre1}</Td>
                                    </Tr>
                                </Tbody>
                                <Tbody>
                                    <Tr key={2}>
                                        <Td>II</Td>
                                        <Td>{notas.bimestre2}</Td>
                                    </Tr>
                                </Tbody>
                                <Tbody>
                                    <Tr key={3}>
                                        <Td>III</Td>
                                        <Td>{notas.bimestre3}</Td>
                                    </Tr>
                                </Tbody>
                                <Tbody>
                                    <Tr key={4}>
                                        <Td>IV</Td>
                                        <Td>{notas.bimestre4}</Td>
                                    </Tr>
                                </Tbody>
                            </Table>
                        ) : (
                            <Text>No hay notas registradas para este estudiante en este curso.</Text>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button onClick={handleClose}>Cerrar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </>
    );
};

export default ModalVerTodasCalificaciones;